begin;

create function private.confirm_station(
  target_station_id uuid,
  expected_version integer,
  status text,
  water boolean,
  ors boolean,
  shade boolean,
  cooling boolean,
  aid boolean
)
returns public.stations
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  station public.stations;
begin
  if actor is null then
    raise sqlstate 'PT401' using message = 'Sign in to confirm a station';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.user_id = actor and p.role = 'operator' and p.station_id = target_station_id
    for share
  ) then
    raise insufficient_privilege using message = 'You cannot confirm this station';
  end if;

  if expected_version is null or expected_version < 1
    or status is null or status not in ('open', 'closed', 'temporary', 'unconfirmed') then
    raise sqlstate 'PT400' using message = 'Provide a valid station status and version';
  end if;

  select s.* into strict station from public.stations s where s.id = target_station_id for update;
  if station.version <> expected_version then
    raise sqlstate 'PT409' using message = 'Refresh the station and try again';
  end if;

  if exists (
    select 1 from public.inventory i
    where i.station_id = target_station_id and i.qty = 0
      and ((i.item = 'water_l' and water is true) or (i.item = 'ors_sachet' and ors is true))
  ) then
    raise sqlstate 'PT409' using message = 'A depleted resource cannot be marked available';
  end if;

  update public.stations s
  set status = confirm_station.status, water = confirm_station.water, ors = confirm_station.ors,
    shade = confirm_station.shade, cooling = confirm_station.cooling, aid = confirm_station.aid,
    source = 'operator', checked_at = clock_timestamp(), version = s.version + 1
  where s.id = target_station_id
  returning s.* into station;

  return station;
end
$$;

create function public.confirm_station(
  station_id uuid,
  expected_version integer,
  status text,
  water boolean,
  ors boolean,
  shade boolean,
  cooling boolean,
  aid boolean
)
returns public.stations
language sql
security invoker
set search_path = ''
as $$
  select * from private.confirm_station($1, $2, $3, $4, $5, $6, $7, $8)
$$;

revoke all on function private.confirm_station(uuid, integer, text, boolean, boolean, boolean, boolean, boolean),
  public.confirm_station(uuid, integer, text, boolean, boolean, boolean, boolean, boolean)
from public, anon, authenticated;

grant execute on function private.confirm_station(uuid, integer, text, boolean, boolean, boolean, boolean, boolean),
  public.confirm_station(uuid, integer, text, boolean, boolean, boolean, boolean, boolean)
to authenticated;

commit;
