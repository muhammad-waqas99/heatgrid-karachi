begin;

do $$
declare
  citizen_id uuid := nullif(current_setting('heatgrid.demo_citizen_id', true), '')::uuid;
  operator_id uuid := nullif(current_setting('heatgrid.demo_operator_id', true), '')::uuid;
  admin_id uuid := nullif(current_setting('heatgrid.demo_admin_id', true), '')::uuid;
  assigned_station constant uuid := '10000000-0000-4000-8000-000000000001';
begin
  if citizen_id is null or operator_id is null or admin_id is null
    or citizen_id = operator_id or citizen_id = admin_id or operator_id = admin_id
    or (select count(*) from auth.users where id in (citizen_id, operator_id, admin_id)) <> 3 then
    raise exception 'Set three distinct pre-created Auth user IDs before seeding';
  end if;

  if exists (
    select 1
    from (values (citizen_id, 'citizen', null::uuid), (operator_id, 'operator', assigned_station),
      (admin_id, 'admin', null::uuid)) as expected(user_id, role, station_id)
    join public.profiles p using (user_id)
    where p.role <> expected.role or p.station_id is distinct from expected.station_id
  ) then
    raise exception 'An existing demo profile has a different role or assignment';
  end if;

  insert into public.stations (id, name, kind, area, address, hours, lat, lng, status, water, shade, cooling, source, checked_at, is_demo)
  select ('10000000-0000-4000-8000-' || lpad(site.number::text, 12, '0'))::uuid,
    site.name, 'demo_camp', site.area, 'Simulated site in ' || site.area, '08:00–20:00 PKT',
    site.lat, site.lng, site.status, site.water, site.shade, site.cooling, 'seed',
    now() - make_interval(mins => site.age), true
  from (values
    (1, 'Saddar Relief Camp', 'Saddar', 24.862, 67.029, 'open', true, true, false, 4),
    (2, 'Mazar Gate Camp', 'Jamshed Town', 24.874, 67.036, 'open', true, false, false, 8),
    (3, 'Hill Park Pavilion', 'PECHS', 24.872, 67.072, 'open', false, true, false, 12),
    (4, 'Empress Market Camp', 'Saddar', 24.862, 67.031, 'open', true, true, false, 30),
    (5, 'Burns Garden Pavilion', 'Civil Lines', 24.849, 67.019, 'open', false, true, false, 17),
    (6, 'Frere Hall Camp', 'Civil Lines', 24.847, 67.033, 'open', true, true, false, 14),
    (7, 'Numaish Camp', 'M.A. Jinnah Road', 24.874, 67.024, 'open', true, false, false, 60),
    (8, 'Garden West Camp', 'Garden', 24.884, 67.017, 'unconfirmed', null, null, null, null),
    (9, 'Bahadurabad Centre', 'Bahadurabad', 24.882, 67.066, 'open', true, false, true, 6),
    (10, 'Kidney Hill Pavilion', 'Kokan Society', 24.882, 67.083, 'temporary', false, true, false, 18),
    (11, 'Tariq Road Camp', 'PECHS', 24.868, 67.058, 'closed', true, false, false, 2),
    (12, 'Boat Basin Camp', 'Clifton', 24.826, 67.021, 'open', true, true, false, 20)
  ) as site(number, name, area, lat, lng, status, water, shade, cooling, age)
  on conflict (id) do nothing;

  insert into public.profiles (user_id, role, station_id) values
    (citizen_id, 'citizen', null),
    (operator_id, 'operator', assigned_station),
    (admin_id, 'admin', null)
  on conflict (user_id) do nothing;

  insert into public.zones (id, center_lat, center_lng, pop, activity, demand, site_name, site_lat, site_lng, eligible)
  select 'demo-zone-' || (cell.number + 1), cell.lat, cell.lng,
    45 + cell.number, 37 + cell.number * 2, 60 - cell.number,
    case when cell.eligible then 'Simulated candidate ' || (cell.number + 1) end,
    case when cell.eligible then cell.lat end, case when cell.eligible then cell.lng end,
    cell.eligible
  from (
    select i as number, 24.854 + (i / 6) * 0.0044966 as lat,
      67.016 + (i % 6) * 0.004954 as lng, i % 3 = 0 as eligible
    from generate_series(0, 23) as i
  ) as cell
  on conflict (id) do nothing;

  insert into public.waste_reports (id, reporter_id, category, severity, description, lat, lng,
    public_lat, public_lng, status, version, is_demo, created_at, updated_at)
  select ('10000000-0000-4000-8000-' || lpad(sample.number::text, 12, '0'))::uuid, citizen_id,
    sample.category, sample.severity, sample.description, sample.lat, sample.lng,
    case when sample.status in ('verified', 'scheduled', 'resolved') then round(sample.lat, 3) end,
    case when sample.status in ('verified', 'scheduled', 'resolved') then round(sample.lng, 3) end,
    sample.status, sample.version, true, now() - interval '10 days', now() - interval '1 day'
  from (values
    (101, 'garbage_accumulation', 'low', 'Discarded bags by the public park entrance.', 24.8883, 67.0314, 'pending', 1),
    (102, 'public_space_cleanliness', 'medium', 'Litter along the public market lane.', 24.8602, 67.0293, 'scheduled', 3),
    (103, 'water_station_hygiene', 'low', 'Packaging in the public waiting area.', 24.8694, 67.0762, 'rejected', 2),
    (104, 'blocked_drainage', 'high', 'Discarded waste beside a roadside drain.', 24.8792, 67.0331, 'verified', 2),
    (105, 'illegal_dumping', 'medium', 'Debris along the pavement.', 24.8614, 67.0552, 'verified', 2),
    (106, 'public_space_cleanliness', 'low', 'Litter on the public walkway.', 24.8152, 67.0284, 'resolved', 4)
  ) as sample(number, category, severity, description, lat, lng, status, version)
  on conflict (id) do nothing;

  insert into public.cleanup_events (id, report_id, organizer_id, title, venue, lat, lng,
    starts_at, ends_at, capacity, status, summary, version, is_demo, created_at, updated_at)
  values
    ('10000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000102', admin_id,
      'Saddar street cleanup', 'Public market entrance', 24.860, 67.029, now() + interval '2 days',
      now() + interval '2 days 2 hours', 12, 'scheduled', null, 1, true, now() - interval '3 days', now() - interval '3 days'),
    ('10000000-0000-4000-8000-000000000202', '10000000-0000-4000-8000-000000000106', admin_id,
      'Clifton walkway cleanup', 'Public promenade entrance', 24.815, 67.028, now() - interval '3 days',
      now() - interval '2 days 22 hours', 18, 'completed', 'The group collected litter along the public walkway.',
      2, true, now() - interval '6 days', now() - interval '2 days')
  on conflict (id) do nothing;

  insert into public.cleanup_participants (event_id, user_id, state, joined_at, updated_at)
  values ('10000000-0000-4000-8000-000000000201', citizen_id, 'joined', now() - interval '1 day', now() - interval '1 day')
  on conflict (event_id, user_id) do nothing;
end
$$;

commit;
