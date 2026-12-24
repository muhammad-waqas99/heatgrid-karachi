begin;

alter function private.is_admin() security definer;

create table public.report_status_history (
  report_id uuid not null references public.waste_reports(id) on delete cascade,
  version integer not null check (version > 0),
  status text not null check (status in ('pending', 'verified', 'rejected', 'scheduled', 'resolved')),
  changed_at timestamptz not null,
  primary key (report_id, version)
);

insert into public.report_status_history (report_id, version, status, changed_at)
select id, version, status, updated_at from public.waste_reports;

create function private.record_report_history()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.report_status_history (report_id, version, status, changed_at)
    values (new.id, new.version, new.status, new.updated_at);
  end if;
  return new;
end
$$;

revoke all on function private.record_report_history() from public, anon, authenticated;
create trigger record_report_history after insert or update on public.waste_reports
for each row execute function private.record_report_history();

create table public.citizen_settings (
  user_id uuid primary key references public.profiles(user_id) on delete cascade default auth.uid(),
  display_name text not null check (length(btrim(display_name)) between 2 and 60),
  water_break_minutes integer not null default 0 check (water_break_minutes in (0, 15, 30, 45, 60))
);

create table public.relief_requests (
  id uuid primary key,
  user_id uuid not null references public.profiles(user_id) default auth.uid(),
  kind text not null check (kind in ('water_station', 'cooling_shelter', 'resource_shortage')),
  lat double precision not null check (lat between 24.70 and 25.20),
  lng double precision not null check (lng between 66.85 and 67.35),
  description text not null check (length(btrim(description)) between 8 and 500),
  state text not null default 'pending' check (state in ('pending', 'reviewed', 'closed')),
  created_at timestamptz not null default now()
);

create index relief_requests_user_created on public.relief_requests (user_id, created_at desc);

create table public.relief_partners (
  id uuid primary key,
  name text not null check (length(btrim(name)) between 2 and 100),
  category text not null check (category in ('community', 'nonprofit', 'government', 'business')),
  station_id uuid references public.stations(id),
  active boolean not null default true
);

create table public.station_operations (
  station_id uuid primary key references public.stations(id),
  capacity integer not null check (capacity between 1 and 100000),
  occupancy integer not null check (occupancy between 0 and capacity),
  updated_at timestamptz not null default now()
);

alter table public.report_status_history enable row level security;
alter table public.citizen_settings enable row level security;
alter table public.relief_requests enable row level security;
alter table public.relief_partners enable row level security;
alter table public.station_operations enable row level security;

revoke all on public.report_status_history, public.citizen_settings, public.relief_requests, public.relief_partners, public.station_operations
from public, anon, authenticated;
grant select on public.report_status_history, public.citizen_settings, public.relief_requests, public.relief_partners, public.station_operations to authenticated;
grant insert (display_name, water_break_minutes), update (display_name, water_break_minutes) on public.citizen_settings to authenticated;
grant insert (id, name, category, station_id, active), update (name, category, station_id, active) on public.relief_partners to authenticated;
grant update (state) on public.relief_requests to authenticated;

create policy report_history_private on public.report_status_history for select to authenticated using (
  exists (select 1 from public.waste_reports r where r.id = report_id)
);
create policy citizen_settings_self on public.citizen_settings for all to authenticated
using (user_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.user_id = citizen_settings.user_id and p.role = 'citizen'))
with check (user_id = (select auth.uid()) and exists (select 1 from public.profiles p where p.user_id = citizen_settings.user_id and p.role = 'citizen'));
create policy relief_requests_private on public.relief_requests for select to authenticated using (
  user_id = (select auth.uid()) or (select private.is_admin())
);
create policy relief_requests_review on public.relief_requests for update to authenticated
using ((select private.is_admin()) and state != 'closed')
with check ((select private.is_admin()) and state in ('reviewed', 'closed'));
create policy relief_partners_admin on public.relief_partners for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy station_operations_staff on public.station_operations for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.profiles p where p.user_id = (select auth.uid())
      and p.role = 'operator' and p.station_id = station_operations.station_id
  )
);
create policy profiles_admin_directory on public.profiles for select to authenticated using (role = 'operator' and (select private.is_admin()));

create function private.submit_relief_request(request_id uuid, request_kind text, point_lat double precision, point_lng double precision, details text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := private.require_community_role('citizen');
  existing public.relief_requests;
begin
  if request_id is null or request_kind not in ('water_station', 'cooling_shelter', 'resource_shortage')
    or point_lat is null or point_lng is null
    or point_lat not between 24.70 and 25.20 or point_lng not between 66.85 and 67.35
    or details is null or length(btrim(details)) not between 8 and 500 then
    raise sqlstate 'PT400' using message = 'Choose a valid request and a public location in Karachi';
  end if;
  perform 1 from public.profiles p where p.user_id = actor for update;
  select r.* into existing from public.relief_requests r where r.id = request_id;
  if found then
    if existing.user_id = actor and existing.kind = request_kind and existing.lat = point_lat
      and existing.lng = point_lng and existing.description = btrim(details) then return request_id; end if;
    raise sqlstate 'PT409' using message = 'The request ID is already in use';
  end if;
  if (select count(*) from public.relief_requests r where r.user_id = actor and r.created_at >= now() - interval '24 hours') >= 10 then
    raise sqlstate 'PT429' using message = 'The daily relief request limit has been reached';
  end if;
  insert into public.relief_requests (id, user_id, kind, lat, lng, description)
  values (request_id, actor, request_kind, point_lat, point_lng, btrim(details));
  return request_id;
end
$$;

create function public.submit_relief_request(id uuid, kind text, lat double precision, lng double precision, description text)
returns uuid language sql security invoker set search_path = ''
as $$ select private.submit_relief_request($1, $2, $3, $4, $5) $$;

create function private.save_station_details(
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
begin
  select p.* into profile from public.profiles p where p.user_id = actor for share;
  if profile.role is distinct from 'admin' and (profile.role is distinct from 'operator' or profile.station_id is distinct from target or expected_version is null) then
    raise insufficient_privilege using message = 'This station is outside your assignment';
  end if;
  if target is null or operating_hours is null or length(btrim(operating_hours)) not between 1 and 100 then
    raise sqlstate 'PT400' using message = 'Station and operating hours are required';
  end if;
  if profile.role = 'admin' and (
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
  elsif profile.role = 'operator' then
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

create function public.save_station_details(
  id uuid, version integer, name text, kind text, area text, address text, hours text, lat double precision, lng double precision
)
returns integer language sql security invoker set search_path = ''
as $$ select private.save_station_details($1, $2, $3, $4, $5, $6, $7, $8, $9) $$;

create function private.save_station_occupancy(target uuid, capacity_value integer, occupancy_value integer)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.user_id = (select auth.uid())
    and (p.role = 'admin' or (p.role = 'operator' and p.station_id = target)) for share) then
    raise insufficient_privilege using message = 'This station is outside your assignment';
  end if;
  if capacity_value is null or occupancy_value is null or capacity_value not between 1 and 100000
    or occupancy_value not between 0 and capacity_value then
    raise sqlstate 'PT400' using message = 'Occupancy must be between zero and capacity';
  end if;
  insert into public.station_operations (station_id, capacity, occupancy)
  values (target, capacity_value, occupancy_value)
  on conflict (station_id) do update set capacity = excluded.capacity, occupancy = excluded.occupancy, updated_at = now();
end
$$;

create function public.save_station_occupancy(station_id uuid, capacity integer, occupancy integer)
returns void language sql security invoker set search_path = ''
as $$ select private.save_station_occupancy($1, $2, $3) $$;

create function private.assign_operator(operator_id uuid, target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_community_role('admin');
  if target is null then raise sqlstate 'PT400' using message = 'Choose a station'; end if;
  update public.profiles p set station_id = target where p.user_id = operator_id and p.role = 'operator';
  if not found then raise sqlstate 'PT404' using message = 'Operator does not exist'; end if;
end
$$;

create function public.assign_operator(user_id uuid, station_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.assign_operator($1, $2) $$;

revoke all on function private.submit_relief_request(uuid,text,double precision,double precision,text),
  public.submit_relief_request(uuid,text,double precision,double precision,text),
  private.save_station_details(uuid,integer,text,text,text,text,text,double precision,double precision),
  public.save_station_details(uuid,integer,text,text,text,text,text,double precision,double precision),
  private.save_station_occupancy(uuid,integer,integer), public.save_station_occupancy(uuid,integer,integer),
  private.assign_operator(uuid,uuid), public.assign_operator(uuid,uuid)
from public, anon, authenticated;
grant execute on function private.submit_relief_request(uuid,text,double precision,double precision,text),
  public.submit_relief_request(uuid,text,double precision,double precision,text),
  private.save_station_details(uuid,integer,text,text,text,text,text,double precision,double precision),
  public.save_station_details(uuid,integer,text,text,text,text,text,double precision,double precision),
  private.save_station_occupancy(uuid,integer,integer), public.save_station_occupancy(uuid,integer,integer),
  private.assign_operator(uuid,uuid), public.assign_operator(uuid,uuid)
to authenticated;

commit;
