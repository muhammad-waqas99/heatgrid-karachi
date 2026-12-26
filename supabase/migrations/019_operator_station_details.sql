begin;

-- Existing stations only. Keep the invoker RPC and existing function grants intact.
create or replace function private.save_station_details(
  target uuid, expected_version integer, station_name text, station_kind text, station_area text,
  station_address text, operating_hours text, point_lat double precision, point_lng double precision
)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  profile public.profiles;
  current_station public.stations;
  result_version integer;
  -- Older operator clients only send hours. Keep those calls narrow.
  hours_only boolean := station_kind is null and station_area is null and station_address is null
    and point_lat is null and point_lng is null;
begin
  select p.* into profile from public.profiles p where p.user_id = actor for share;
  if profile.role is distinct from 'admin' and (profile.role is distinct from 'operator' or expected_version is null) then
    raise insufficient_privilege using message = 'Only administrators may create stations. Existing stations require an operator or administrator.';
  end if;
  if target is null or operating_hours is null or length(btrim(operating_hours)) not between 1 and 100 then
    raise sqlstate 'PT400' using message = 'Station and operating hours are required';
  end if;
  if (profile.role = 'admin' or not hours_only) and (
    coalesce(length(btrim(station_name)), 0) not between 2 and 100
    or coalesce(length(btrim(station_kind)), 0) not between 2 and 60
    or coalesce(length(btrim(station_area)), 0) not between 2 and 100
    or coalesce(length(btrim(station_address)), 0) not between 2 and 200
    or point_lat is null or point_lng is null or point_lat not between 24.70 and 25.20 or point_lng not between 66.85 and 67.35
  ) then raise sqlstate 'PT400' using message = 'Station details and a Karachi location are required'; end if;
  select s.* into current_station from public.stations s where s.id = target for update;
  if found and current_station.version is distinct from expected_version then
    raise sqlstate 'PT409' using message = 'Refresh the station before editing';
  end if;
  if not found then
    if expected_version is not null then raise sqlstate 'PT404' using message = 'Station not found'; end if;
    insert into public.stations (id, name, kind, area, address, hours, lat, lng)
    values (target, btrim(station_name), btrim(station_kind), btrim(station_area), btrim(station_address), btrim(operating_hours), point_lat, point_lng)
    on conflict (id) do nothing returning version into result_version;
    if result_version is null then raise sqlstate 'PT409' using message = 'Station already exists'; end if;
  elsif profile.role = 'operator' and hours_only then
    update public.stations s set hours = btrim(operating_hours), version = s.version + 1 where s.id = target
    returning version into result_version;
  else
    update public.stations s set name = btrim(station_name), kind = btrim(station_kind), area = btrim(station_area),
      address = btrim(station_address), hours = btrim(operating_hours), lat = point_lat, lng = point_lng,
      checked_at = case when (s.lat, s.lng) is distinct from (point_lat, point_lng) then null else s.checked_at end,
      version = s.version + 1 where s.id = target
    returning version into result_version;
  end if;
  return result_version;
end
$$;

commit;
