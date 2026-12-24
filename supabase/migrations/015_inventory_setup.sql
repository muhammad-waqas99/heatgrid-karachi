begin;

create function private.configure_inventory(
  target_station uuid, supply_item text, initial_quantity integer, low_threshold integer, supply_eta timestamptz
)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  balance integer;
begin
  perform private.require_community_role('admin');
  if target_station is null or supply_item is null or supply_item not in ('water_l', 'ors_sachet')
    or initial_quantity is null or initial_quantity < 0 or low_threshold is null or low_threshold < 0
    or (supply_eta is not null and (not isfinite(supply_eta) or supply_eta <= now())) then
    raise sqlstate 'PT400' using message = 'Choose a supply, nonnegative quantities and a future delivery time';
  end if;
  perform 1 from public.stations s where s.id = target_station for update;
  if not found then raise sqlstate 'PT404' using message = 'Station not found'; end if;
  insert into public.inventory (station_id, item, qty, low_qty, next_supply_at)
  values (target_station, supply_item, initial_quantity, low_threshold, supply_eta)
  on conflict (station_id,item) do update
    set low_qty = excluded.low_qty, next_supply_at = excluded.next_supply_at, updated_at = now()
  returning qty into balance;
  if balance = 0 then
    update public.stations s
    set water = case when supply_item = 'water_l' then false else s.water end,
      ors = case when supply_item = 'ors_sachet' then false else s.ors end,
      version = s.version + 1
    where s.id = target_station and (
      (supply_item = 'water_l' and s.water is distinct from false)
      or (supply_item = 'ors_sachet' and s.ors is distinct from false)
    );
  end if;
end
$$;

create function public.configure_inventory(
  station_id uuid, item text, initial_qty integer, low_qty integer, next_supply_at timestamptz
)
returns void language sql security invoker set search_path = ''
as $$ select private.configure_inventory($1,$2,$3,$4,$5) $$;

revoke all on function private.configure_inventory(uuid,text,integer,integer,timestamptz),
  public.configure_inventory(uuid,text,integer,integer,timestamptz)
from public, anon, authenticated;
grant execute on function private.configure_inventory(uuid,text,integer,integer,timestamptz),
  public.configure_inventory(uuid,text,integer,integer,timestamptz)
to authenticated;

commit;
