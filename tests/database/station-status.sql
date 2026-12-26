begin;

insert into auth.users (id) values ('81000000-0000-4000-8000-000000000001'), ('81000000-0000-4000-8000-000000000002');

insert into public.stations (id, name, kind, area, address, hours, lat, lng) values
  ('81000000-0000-4000-8000-000000000010', 'Assigned', 'camp', 'Saddar', 'Test', 'Test', 24.86, 67.03),
  ('81000000-0000-4000-8000-000000000011', 'Other', 'camp', 'Saddar', 'Test', 'Test', 24.86, 67.03);

insert into public.profiles (user_id, role, station_id) values
  ('81000000-0000-4000-8000-000000000001', 'operator', '81000000-0000-4000-8000-000000000010'),
  ('81000000-0000-4000-8000-000000000002', 'admin', null);

insert into public.inventory (station_id, item, qty, low_qty)
values ('81000000-0000-4000-8000-000000000010', 'ors_sachet', 0, 2);

insert into auth.users(id) values ('81000000-0000-4000-8000-000000000003');
insert into public.profiles(user_id,role) values ('81000000-0000-4000-8000-000000000003','citizen');
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000003"}', true);
do $test$
begin
  perform public.confirm_station('81000000-0000-4000-8000-000000000011', 1, 'open', true, false, true, false, null);
  raise exception 'Citizen confirmed a station';
exception when insufficient_privilege then null;
end
$test$;
select pg_catalog.set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  saved public.stations;
begin
  select * into saved from public.confirm_station(
    '81000000-0000-4000-8000-000000000011', 1, 'open', true, false, true, false, null
  );
  if saved.version <> 2 or saved.id <> '81000000-0000-4000-8000-000000000011'
     or saved.water is distinct from true or saved.checked_at is null then
    raise exception 'Cross-station check did not update the selected station';
  end if;

  begin
    perform public.confirm_station('81000000-0000-4000-8000-000000000010', 1, 'open', true, true, true, false, null);
    raise exception 'An empty inventory item was marked available';
  exception when sqlstate 'PT409' then null;
  end;

  select * into saved from public.confirm_station(
    '81000000-0000-4000-8000-000000000010', 1, 'open', true, false, true, false, null
  );
  if saved.version <> 2 or saved.checked_at is null or saved.source <> 'operator'
    or saved.water is distinct from true or saved.ors is distinct from false or saved.aid is not null then
    raise exception 'The confirmation snapshot is incomplete';
  end if;

  begin
    perform public.confirm_station('81000000-0000-4000-8000-000000000010', 1, 'closed', false, false, false, false, false);
    raise exception 'A stale version modified the station';
  exception when sqlstate 'PT409' then null;
  end;

  if (select version from public.stations where id = saved.id) <> 2 then
    raise exception 'A rejected confirmation changed the version';
  end if;
end
$$;

select pg_catalog.set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000002"}', true);

do $$
begin
  begin
    perform public.confirm_station('81000000-0000-4000-8000-000000000010', 2, 'closed', false, false, false, false, false);
    raise exception 'An admin modified operator status';
  exception when sqlstate '42501' then null;
  end;
end
$$;

reset role;
set local role anon;

do $$
begin
  if pg_catalog.has_function_privilege(
    current_user, 'public.confirm_station(uuid,integer,text,boolean,boolean,boolean,boolean,boolean)', 'EXECUTE'
  ) then
    raise exception 'Guest can execute station confirmation';
  end if;
end
$$;

reset role;

set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{}', true);

do $$
begin
  begin
    perform public.confirm_station('81000000-0000-4000-8000-000000000010', 2, 'closed', false, false, false, false, false);
    raise exception 'A request without an identity confirmed the station';
  exception when sqlstate 'PT401' then null;
  end;
end
$$;

reset role;
rollback;
