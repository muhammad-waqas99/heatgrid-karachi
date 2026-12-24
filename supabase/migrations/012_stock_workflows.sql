begin;

create function private.lock_operator_stock(actor uuid, target_station uuid, target_item text)
returns public.inventory
language plpgsql
set search_path = ''
as $$
declare
  stock public.inventory;
begin
  if not exists (
    select 1 from public.profiles p
    where p.user_id = actor and p.role = 'operator' and p.station_id = target_station
    for share
  ) then
    raise insufficient_privilege using message = 'This station is outside your assignment';
  end if;

  perform 1 from public.stations s where s.id = target_station for update;
  select i.* into stock from public.inventory i
  where i.station_id = target_station and i.item = target_item for update;
  if not found then
    raise sqlstate 'PT404' using message = 'This supply is not tracked at the station';
  end if;
  return stock;
end
$$;

create function private.record_usage(target_station uuid, target_item text, used_amount integer, submitted_action_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.require_community_role('operator');
  stock public.inventory;
  movement public.movements;
  next_qty integer;
begin
  if target_station is null or submitted_action_id is null or used_amount is null or used_amount <= 0
    or target_item is null or target_item not in ('water_l', 'ors_sachet') then
    raise sqlstate 'PT400' using message = 'Provide a tracked item, positive quantity and action ID';
  end if;

  stock := private.lock_operator_stock(actor, target_station, target_item);

  select m.* into movement from public.movements m where m.action_id = submitted_action_id;
  if found then
    if movement.actor_id <> actor or movement.station_id <> target_station
      or movement.item <> target_item or movement.kind <> 'usage' or movement.delta <> -used_amount then
      raise sqlstate 'PT409' using message = 'The usage action ID is already in use';
    end if;
    return jsonb_build_object('movement_id', movement.id, 'balance', stock.qty);
  end if;

  next_qty := stock.qty - used_amount;
  if next_qty < 0 then
    raise sqlstate 'PT409' using message = 'The selected quantity exceeds the stock balance';
  end if;

  insert into public.movements (station_id, item, kind, delta, actor_id, at, action_id)
  values (target_station, target_item, 'usage', -used_amount, actor, clock_timestamp(), submitted_action_id)
  on conflict (action_id) do nothing returning * into movement;
  if not found then
    raise sqlstate 'PT409' using message = 'The usage action ID is already in use';
  end if;

  update public.inventory i set qty = next_qty, updated_at = clock_timestamp()
  where i.station_id = target_station and i.item = target_item;
  if next_qty = 0 then
    update public.stations s
    set water = case when target_item = 'water_l' then false else s.water end,
      ors = case when target_item = 'ors_sachet' then false else s.ors end,
      version = s.version + 1
    where s.id = target_station;
  end if;

  return jsonb_build_object('movement_id', movement.id, 'balance', next_qty);
end
$$;

create function private.manage_restock(
  requested_action text, request_id uuid, target_station uuid, target_item text, requested_amount integer
)
returns public.restocks
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid;
  stock public.inventory;
  saved public.restocks;
  changed_at timestamptz;
begin
  if requested_action is null or requested_action not in ('request', 'approve', 'reject', 'receive') or request_id is null then
    raise sqlstate 'PT400' using message = 'Choose a restock action and provide its request ID';
  end if;

  if requested_action in ('approve', 'reject') then
    actor := private.require_community_role('admin');
    if target_station is not null or target_item is not null or requested_amount is not null then
      raise sqlstate 'PT400' using message = 'Decide the request using its existing quantity';
    end if;

    select r.* into saved from public.restocks r where r.id = request_id for update;
    if not found then
      raise sqlstate 'PT404' using message = 'Restock request not found';
    end if;
    if (saved.state = 'approved' and requested_action = 'approve')
      or (saved.state = 'rejected' and requested_action = 'reject') then
      return saved;
    end if;
    if saved.state <> 'pending' then
      raise sqlstate 'PT409' using message = 'Only pending requests can be reviewed';
    end if;

    update public.restocks r
    set state = case when requested_action = 'approve' then 'approved' else 'rejected' end,
      decided_at = clock_timestamp(), decided_by = actor
    where r.id = request_id returning r.* into saved;
    return saved;
  end if;

  actor := private.require_community_role('operator');
  if requested_amount is null or requested_amount <= 0 then
    raise sqlstate 'PT400' using message = 'Provide a positive quantity';
  end if;

  if requested_action = 'request' then
    if target_station is null or target_item is null or target_item not in ('water_l', 'ors_sachet') then
      raise sqlstate 'PT400' using message = 'Choose a tracked supply at your station';
    end if;
    stock := private.lock_operator_stock(actor, target_station, target_item);
    select r.* into saved from public.restocks r where r.id = request_id;

    if found then
      if saved.station_id <> target_station or saved.item <> target_item
        or saved.amount <> requested_amount or saved.requested_by <> actor then
        raise sqlstate 'PT409' using message = 'The restock request ID is already in use';
      end if;
      return saved;
    end if;

    insert into public.restocks (id, station_id, item, amount, requested_by)
    values (request_id, target_station, target_item, requested_amount, actor)
    on conflict do nothing returning * into saved;
    if not found then
      raise sqlstate 'PT409' using message = 'An open request or submitted ID already exists';
    end if;
    return saved;
  end if;

  if target_station is not null or target_item is not null then
    raise sqlstate 'PT400' using message = 'Receive the request at its original station and item';
  end if;
  select r.* into saved from public.restocks r where r.id = request_id;
  if not found then
    raise sqlstate 'PT404' using message = 'Restock request not found';
  end if;
  stock := private.lock_operator_stock(actor, saved.station_id, saved.item);
  select r.* into strict saved from public.restocks r where r.id = request_id for update;
  if requested_amount <> saved.amount then
    raise sqlstate 'PT409' using message = 'Receipt must match the approved amount';
  end if;
  if saved.state = 'received' then return saved; end if;
  if saved.state <> 'approved' then
    raise sqlstate 'PT409' using message = 'Only approved requests can be received';
  end if;
  if stock.qty::bigint + saved.amount > 2147483647 then
    raise sqlstate 'PT409' using message = 'The receipt would exceed supported inventory bounds';
  end if;

  changed_at := clock_timestamp();
  insert into public.movements (station_id, item, kind, delta, actor_id, at, restock_id, action_id)
  values (saved.station_id, saved.item, 'receipt', saved.amount, actor, changed_at, saved.id, gen_random_uuid());
  update public.inventory i set qty = i.qty + saved.amount, next_supply_at = null, updated_at = changed_at
  where i.station_id = saved.station_id and i.item = saved.item;
  update public.restocks r set state = 'received', received_at = changed_at, received_by = actor
  where r.id = request_id returning r.* into saved;
  return saved;
end
$$;

create function public.record_usage(station_id uuid, item text, amount integer, action_id uuid)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_usage($1, $2, $3, $4)
$$;

create function public.manage_restock(
  action text, id uuid, station_id uuid default null, item text default null, amount integer default null
)
returns public.restocks
language sql
security invoker
set search_path = ''
as $$
  select * from private.manage_restock($1, $2, $3, $4, $5)
$$;

revoke all on function private.lock_operator_stock(uuid, uuid, text) from public, anon, authenticated;
revoke all on function private.record_usage(uuid, text, integer, uuid), public.record_usage(uuid, text, integer, uuid),
  private.manage_restock(text, uuid, uuid, text, integer), public.manage_restock(text, uuid, uuid, text, integer)
from public, anon, authenticated;
grant execute on function private.record_usage(uuid, text, integer, uuid), public.record_usage(uuid, text, integer, uuid),
  private.manage_restock(text, uuid, uuid, text, integer), public.manage_restock(text, uuid, uuid, text, integer)
to authenticated;

do $$
declare
  table_name text;
begin
  if not exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then return; end if;
  foreach table_name in array array['inventory', 'restocks'] loop
    if not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end
$$;

commit;
