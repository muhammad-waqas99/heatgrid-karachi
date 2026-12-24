begin;

do $$
declare
  table_name text;
  privilege_name text;
begin
  foreach table_name in array array['stations', 'profiles', 'inventory', 'movements', 'restocks', 'zones',
    'waste_reports', 'cleanup_events', 'cleanup_participants', 'report_evidence'] loop
    if not exists (
      select 1 from pg_catalog.pg_class
      where oid = ('public.' || table_name)::regclass and relrowsecurity
    ) then
      raise exception 'RLS is missing on %', table_name;
    end if;

    foreach privilege_name in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'] loop
      if pg_catalog.has_table_privilege('anon', 'public.' || table_name, privilege_name)
        or pg_catalog.has_table_privilege('authenticated', 'public.' || table_name, privilege_name) then
        raise exception 'Unauthorized % grant on %', privilege_name, table_name;
      end if;
    end loop;
  end loop;

  if exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename not in ('stations', 'inventory', 'restocks')
  ) or not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stations'
  ) then
    raise exception 'The Realtime publication includes a table outside the station and staff stock scope';
  end if;
end
$$;

insert into auth.users (id) values
  ('80000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000002'),
  ('80000000-0000-4000-8000-000000000003'),
  ('80000000-0000-4000-8000-000000000004');

insert into public.stations (id, name, kind, area, address, hours, lat, lng, status, source, is_demo)
values
  ('80000000-0000-4000-8000-000000000010', 'Test A', 'camp', 'Saddar', 'Test A', 'Test', 24.861, 67.030, 'open', 'seed', true),
  ('80000000-0000-4000-8000-000000000011', 'Test B', 'camp', 'Saddar', 'Test B', 'Test', 24.862, 67.029, 'closed', 'seed', true);

insert into public.profiles (user_id, role, station_id) values
  ('80000000-0000-4000-8000-000000000001', 'citizen', null),
  ('80000000-0000-4000-8000-000000000002', 'operator', '80000000-0000-4000-8000-000000000010'),
  ('80000000-0000-4000-8000-000000000003', 'admin', null),
  ('80000000-0000-4000-8000-000000000004', 'citizen', null);

insert into public.inventory (station_id, item, qty, low_qty)
select id, 'water_l', 10, 2 from public.stations where id in (
  '80000000-0000-4000-8000-000000000010',
  '80000000-0000-4000-8000-000000000011'
);

insert into public.waste_reports (id, reporter_id, category, severity, description, lat, lng)
values
  ('80000000-0000-4000-8000-000000000020', '80000000-0000-4000-8000-000000000001', 'illegal_dumping', 'low', 'Test public location', 24.8611, 67.0309),
  ('80000000-0000-4000-8000-000000000021', '80000000-0000-4000-8000-000000000004', 'blocked_drainage', 'medium', 'Another test public location', 24.8621, 67.0309);

set local role anon;

do $$
begin
  if (select count(*) from public.stations where name in ('Test A', 'Test B')) <> 2 then
    raise exception 'Guests cannot discover the stations';
  end if;
  if pg_catalog.has_table_privilege(current_user, 'public.waste_reports', 'SELECT')
    or pg_catalog.has_table_privilege(current_user, 'public.cleanup_events', 'SELECT')
    or pg_catalog.has_table_privilege(current_user, 'public.cleanup_participants', 'SELECT')
    or pg_catalog.has_table_privilege(current_user, 'public.report_evidence', 'SELECT')
    or pg_catalog.has_table_privilege(current_user, 'public.profiles', 'SELECT')
    or pg_catalog.has_table_privilege(current_user, 'public.inventory', 'SELECT') then
    raise exception 'Guest has access to a private base table';
  end if;
end
$$;

reset role;
set local role authenticated;
select pg_catalog.set_config('request.jwt.claims', '{"sub":"80000000-0000-4000-8000-000000000001"}', true);

do $$
begin
  if (select count(*) from public.profiles) <> 1
    or (select count(*) from public.waste_reports) <> 1
    or not exists (select 1 from public.waste_reports where id = '80000000-0000-4000-8000-000000000020')
    or exists (select 1 from public.inventory) then
    raise exception 'Citizen scope is wrong';
  end if;
  if pg_catalog.has_table_privilege(current_user, 'public.profiles', 'UPDATE')
    or pg_catalog.has_table_privilege(current_user, 'public.waste_reports', 'INSERT')
    or pg_catalog.has_table_privilege(current_user, 'public.cleanup_participants', 'DELETE') then
    raise exception 'Direct writes are granted';
  end if;
end
$$;

select pg_catalog.set_config('request.jwt.claims', '{"sub":"80000000-0000-4000-8000-000000000002"}', true);

do $$
begin
  if (select count(*) from public.profiles) <> 1
    or (select count(*) from public.inventory) <> 1
    or exists (select 1 from public.inventory where station_id <> '80000000-0000-4000-8000-000000000010')
    or exists (select 1 from public.waste_reports) then
    raise exception 'Operator scope is wrong';
  end if;
end
$$;

select pg_catalog.set_config('request.jwt.claims', '{"sub":"80000000-0000-4000-8000-000000000003"}', true);

do $$
begin
  if (select count(*) from public.profiles) <> 2
    or (select count(*) from public.inventory where station_id in ('80000000-0000-4000-8000-000000000010', '80000000-0000-4000-8000-000000000011')) <> 2
    or (select count(*) from public.waste_reports where id in ('80000000-0000-4000-8000-000000000020', '80000000-0000-4000-8000-000000000021')) <> 2
    or pg_catalog.has_table_privilege(current_user, 'public.stations', 'UPDATE') then
    raise exception 'Admin scope is wrong';
  end if;
end
$$;

reset role;
rollback;
