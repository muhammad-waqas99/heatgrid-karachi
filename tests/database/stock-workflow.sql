begin;

insert into auth.users (id) values
  ('87000000-0000-4000-8000-000000000001'), ('87000000-0000-4000-8000-000000000002'), ('87000000-0000-4000-8000-000000000003');
insert into public.stations (id, name, kind, area, address, hours, lat, lng, water)
values ('87000000-0000-4000-8000-000000000010', 'Stock test', 'camp', 'Saddar', 'Test', 'Test', 24.86, 67.03, true),
  ('87000000-0000-4000-8000-000000000011', 'Other site', 'camp', 'Saddar', 'Test', 'Test', 24.87, 67.03, true);
insert into public.profiles (user_id, role, station_id) values
  ('87000000-0000-4000-8000-000000000001', 'operator', '87000000-0000-4000-8000-000000000010'),
  ('87000000-0000-4000-8000-000000000002', 'admin', null),
  ('87000000-0000-4000-8000-000000000003', 'citizen', null);
insert into public.inventory (station_id, item, qty, low_qty, next_supply_at)
select id, 'water_l', 10, 2, now() + interval '4 hours' from public.stations where id::text like '87000000-%';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"87000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  site constant uuid := '87000000-0000-4000-8000-000000000010';
  other constant uuid := '87000000-0000-4000-8000-000000000011';
  action_id constant uuid := '87000000-0000-4000-8000-000000000020';
  request_id constant uuid := '87000000-0000-4000-8000-000000000021';
  saved jsonb;
begin
  begin
    perform public.record_usage(other, 'water_l', 1, action_id);
    raise exception 'Cross-station usage was recorded';
  exception when sqlstate '42501' then null;
  end;
  begin
    perform public.record_usage(site, 'water_l', 11, action_id);
    raise exception 'Negative stock was recorded';
  exception when sqlstate 'PT409' then null;
  end;

  saved := public.record_usage(site, 'water_l', 10, action_id);
  if saved ->> 'balance' <> '0' or saved is distinct from public.record_usage(site, 'water_l', 10, action_id)
    or (select water from public.stations where id = site) is distinct from false then
    raise exception 'Depletion did not clear the public flag or identical usage retried incorrectly';
  end if;
  begin
    perform public.record_usage(site, 'water_l', 1, action_id);
    raise exception 'A changed usage retry was accepted';
  exception when sqlstate 'PT409' then null;
  end;

  perform public.manage_restock('request', request_id, site, 'water_l', 20);
  perform public.manage_restock('request', request_id, site, 'water_l', 20);
  begin
    perform public.manage_restock('request', '87000000-0000-4000-8000-000000000022', site, 'water_l', 10);
    raise exception 'Second open request was accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.manage_restock('approve', request_id);
    raise exception 'An operator approved a delivery';
  exception when sqlstate '42501' then null;
  end;
  begin
    perform public.manage_restock('receive', request_id, amount => 20);
    raise exception 'A pending request was received';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"87000000-0000-4000-8000-000000000002"}', true);
select id from public.manage_restock('approve', '87000000-0000-4000-8000-000000000021');
select set_config('request.jwt.claims', '{"sub":"87000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  site constant uuid := '87000000-0000-4000-8000-000000000010';
  request_id constant uuid := '87000000-0000-4000-8000-000000000021';
begin
  begin
    perform public.manage_restock('receive', request_id, amount => 19);
    raise exception 'A mismatched delivery amount was accepted';
  exception when sqlstate 'PT409' then null;
  end;

  perform public.manage_restock('receive', request_id, amount => 20);
  perform public.manage_restock('receive', request_id, amount => 20);
  if not exists (select 1 from public.inventory where station_id = site and qty = 20 and next_supply_at is null)
    or (select count(*) from public.movements where station_id = site and kind = 'receipt') <> 1
    or (select water from public.stations where id = site) is distinct from false then
    raise exception 'Receipt was duplicated or lacked a matching ledger row';
  end if;
end
$$;

reset role;
rollback;
