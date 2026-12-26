begin;

insert into auth.users (id) values
  ('83000000-0000-4000-8000-000000000001'),
  ('83000000-0000-4000-8000-000000000002'),
  ('83000000-0000-4000-8000-000000000003'),
  ('83000000-0000-4000-8000-000000000004');

insert into public.stations (id, name, kind, area, address, hours, lat, lng)
values ('83000000-0000-4000-8000-000000000010', 'Test', 'camp', 'Saddar', 'Test', 'Test', 24.86, 67.03);

insert into public.profiles (user_id, role, station_id) values
  ('83000000-0000-4000-8000-000000000001', 'citizen', null),
  ('83000000-0000-4000-8000-000000000002', 'citizen', null),
  ('83000000-0000-4000-8000-000000000003', 'admin', null),
  ('83000000-0000-4000-8000-000000000004', 'operator', '83000000-0000-4000-8000-000000000010');

set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  report_id constant uuid := '83000000-0000-4000-8000-000000000011';
  original public.waste_reports;
  retry public.waste_reports;
begin
  original := public.submit_report(report_id, 'illegal_dumping', 'high', E'\n Waste by the public path \t', 24.8614, 67.0306);
  retry := public.submit_report(report_id, 'illegal_dumping', 'high', 'Waste by the public path', 24.8614, 67.0306);
  if original is distinct from retry or original.status <> 'pending' or original.version <> 1
    or original.reporter_id <> auth.uid() or original.public_lat is not null or original.public_lng is not null
    or (select count(*) from public.waste_reports where id = report_id) <> 1 then
    raise exception 'Submission or idempotent retry did not preserve the pending report';
  end if;

  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'low', 'Waste by the public path', 24.8614, 67.0306);
    raise exception 'A changed retry overwrote a report';
  exception when sqlstate 'PT409' then null;
  end;

  begin
    perform public.review_report(report_id, 1, 'verify');
    raise exception 'A citizen verified their own report';
  exception when sqlstate '42501' then null;
  end;

  if jsonb_array_length(public.get_city_layers(report_id => report_id) -> 'reports') <> 0 then
    raise exception 'A pending report reached the public projection';
  end if;
end
$$;

do $$
declare
  report_id constant uuid := '83000000-0000-4000-8000-000000000012';
begin
  begin
    perform public.submit_report(report_id, 'unknown', 'high', 'Test', 24.8614, 67.0306);
    raise exception 'Unknown category was accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'severe', 'Test', 24.8614, 67.0306);
    raise exception 'Unknown severity was accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'high', E'\n\t', 24.8614, 67.0306);
    raise exception 'Blank description was accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'high', repeat('a', 501), 24.8614, 67.0306);
    raise exception 'Oversized description was accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'high', 'Test', 'NaN', 67.0306);
    raise exception 'Nonfinite coordinates were accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'high', 'Test', 25.2001, 67.0306);
    raise exception 'An out-of-area pin was accepted';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'high', 'Test', 24.8614, 67.0306, report_id);
    raise exception 'A missing station was accepted';
  exception when sqlstate 'PT400' then null;
  end;

  if exists (select 1 from public.waste_reports where id = report_id) then
    raise exception 'An invalid submission wrote a report';
  end if;
  perform public.submit_report(report_id, 'water_station_hygiene', 'low', 'Litter at the gate', 24.86, 67.03, '83000000-0000-4000-8000-000000000010');
end
$$;

select pg_catalog.set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000002"}', true);
do $$
declare
  report_id constant uuid := '83000000-0000-4000-8000-000000000011';
begin
  if exists (select 1 from public.waste_reports where id = report_id) then
    raise exception 'A second citizen can read the raw report';
  end if;
  begin
    perform public.submit_report(report_id, 'illegal_dumping', 'high', 'Waste by the public path', 24.8614, 67.0306);
    raise exception 'A second citizen replayed another citizen report';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;

select pg_catalog.set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000004"}', true);
do $$
begin
  begin
    perform public.submit_report('83000000-0000-4000-8000-000000000013', 'illegal_dumping', 'high', 'Test', 24.8614, 67.0306);
    raise exception 'Operator can submit a citizen report';
  exception when sqlstate '42501' then null;
  end;
  begin
    perform public.review_report('83000000-0000-4000-8000-000000000011', 1, 'verify');
    raise exception 'Operator can verify a report';
  exception when sqlstate '42501' then null;
  end;
end
$$;

select pg_catalog.set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000003"}', true);
do $$
declare
  report_id constant uuid := '83000000-0000-4000-8000-000000000011';
  rejected_id constant uuid := '83000000-0000-4000-8000-000000000012';
  reviewed record;
begin
  begin
    perform public.review_report(report_id, 2, 'verify');
    raise exception 'A stale review version was accepted';
  exception when sqlstate 'PT409' then null;
  end;
  select * into reviewed from public.review_report(report_id, 1, 'verify');
  if reviewed.status <> 'verified' or reviewed.version <> 2 then
    raise exception 'Verification returned an unexpected status or version';
  end if;
  begin
    perform public.review_report(report_id, 2, 'reject');
    raise exception 'A reviewed report was modified again';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.review_report(rejected_id, 1, 'reject');
    raise exception 'Rejection without feedback was accepted';
  exception when sqlstate 'PT409' then null; end;
  perform public.civic_act('Reject',jsonb_build_object('id',rejected_id,'revision',1,'note','Location cannot be verified'));
  if not exists (
    select 1 from public.waste_reports where id = report_id and public_lat = 24.861 and public_lng = 67.031
      and lat = 24.8614 and lng = 67.0306 and status = 'verified' and version = 2
  ) or not exists (
    select 1 from public.waste_reports where id = rejected_id and status = 'rejected' and public_lat is null
      and public_lng is null and version = 2
  ) then
    raise exception 'Review wrote an invalid snapshot';
  end if;
end
$$;

reset role;
set local role anon;
do $$
declare
  report_id constant uuid := '83000000-0000-4000-8000-000000000011';
  projection jsonb := public.get_city_layers(report_id => report_id) #> '{reports,0}';
begin
  if projection is null or (projection ->> 'lat')::numeric <> 24.861 or (projection ->> 'lng')::numeric <> 67.031
    or projection ?| array['reporterId', 'reporter_id', 'description', 'stationId', 'evidence', 'version'] then
    raise exception 'Public projection did not isolate and round the verified pin';
  end if;
  if jsonb_array_length(public.get_city_layers(report_id => '83000000-0000-4000-8000-000000000012') -> 'reports') <> 0 then
    raise exception 'A rejected report became public';
  end if;
  if pg_catalog.has_function_privilege(current_user,
    'public.submit_report(uuid,text,text,text,double precision,double precision,uuid)', 'EXECUTE'
  ) or pg_catalog.has_function_privilege(current_user, 'public.review_report(uuid,integer,text)', 'EXECUTE') then
    raise exception 'The guest role can execute a report mutation';
  end if;
end
$$;

reset role;
do $$
begin
  if (select count(*) from realtime.test_broadcasts) <> 1 or not exists(
    select 1 from realtime.test_broadcasts
    where payload = '{}'::jsonb and event = 'city_layers_changed' and topic = 'heatgrid-public-city' and not private
  ) then
    raise exception 'Only public report changes may emit a payload-free city invalidation';
  end if;
end
$$;

rollback;
