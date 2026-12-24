begin;

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create function private.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = 'admin'
  )
$$;

create function private.can_read_station_stock(requested_station uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid())
      and (role = 'admin' or (role = 'operator' and station_id = requested_station))
  )
$$;

revoke all on function private.is_admin(), private.can_read_station_stock(uuid)
from public, anon, authenticated;
grant execute on function private.is_admin(), private.can_read_station_stock(uuid)
to authenticated;

grant select on public.stations to anon, authenticated;
grant select on public.profiles, public.inventory, public.movements, public.restocks, public.zones to authenticated;

create policy stations_public_read on public.stations
for select to anon, authenticated using (true);

create policy profiles_own_read on public.profiles
for select to authenticated using (user_id = (select auth.uid()));

create policy inventory_staff_read on public.inventory
for select to authenticated using (private.can_read_station_stock(station_id));

create policy movements_staff_read on public.movements
for select to authenticated using (private.can_read_station_stock(station_id));

create policy restocks_staff_read on public.restocks
for select to authenticated using (private.can_read_station_stock(station_id));

create policy zones_admin_read on public.zones
for select to authenticated using ((select private.is_admin()));

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stations'
    ) then
    alter publication supabase_realtime add table public.stations;
  end if;
end
$$;

commit;
