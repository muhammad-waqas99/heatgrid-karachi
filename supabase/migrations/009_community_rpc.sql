begin;

create function private.require_community_role(required_role text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise sqlstate 'PT401' using message = 'Sign in to continue';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.user_id = actor and p.role = required_role
    for share
  ) then
    raise insufficient_privilege using message = 'This action is unavailable for your account';
  end if;

  return actor;
end
$$;

create function private.submit_report(
  report_id uuid,
  report_category text,
  report_severity text,
  report_description text,
  report_lat double precision,
  report_lng double precision,
  linked_station_id uuid
)
returns public.waste_reports
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.require_community_role('citizen');
  normalized_description text := regexp_replace(report_description, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  saved public.waste_reports;
begin
  if report_id is null or report_category is null or report_category not in (
      'garbage_accumulation', 'illegal_dumping', 'blocked_drainage', 'public_space_cleanliness', 'water_station_hygiene'
    ) or report_severity is null or report_severity not in ('low', 'medium', 'high')
    or normalized_description is null or char_length(normalized_description) not between 1 and 500
    or report_lat is null or report_lat not between 24.70 and 25.20
    or report_lng is null or report_lng not between 66.85 and 67.35 then
    raise sqlstate 'PT400' using message = 'Enter a valid report with a public-area pin and a description of up to 500 characters';
  end if;

  if linked_station_id is not null and not exists (
    select 1 from public.stations s where s.id = linked_station_id for key share
  ) then
    raise sqlstate 'PT400' using message = 'The linked station could not be found';
  end if;

  insert into public.waste_reports (id, reporter_id, category, severity, description, lat, lng, station_id)
  values (report_id, actor, report_category, report_severity, normalized_description, report_lat, report_lng, linked_station_id)
  on conflict (id) do nothing
  returning * into saved;

  if found then return saved; end if;

  select r.* into saved from public.waste_reports r where r.id = report_id;
  if not found or saved.reporter_id is distinct from actor or saved.category is distinct from report_category
    or saved.severity is distinct from report_severity or saved.description is distinct from normalized_description
    or saved.lat is distinct from report_lat or saved.lng is distinct from report_lng
    or saved.station_id is distinct from linked_station_id then
    raise sqlstate 'PT409' using message = 'The report action ID is already in use';
  end if;

  return saved;
end
$$;

create function private.review_report(report_id uuid, expected_version integer, review_action text)
returns table (status text, version integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.waste_reports;
  next_status text;
begin
  perform private.require_community_role('admin');

  if report_id is null or expected_version is null or expected_version < 1
    or review_action is null or review_action not in ('verify', 'reject') then
    raise sqlstate 'PT400' using message = 'Provide a valid report version and review action';
  end if;

  select r.* into saved from public.waste_reports r where r.id = report_id for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Report not found';
  end if;
  if saved.version <> expected_version or saved.status <> 'pending' then
    raise sqlstate 'PT409' using message = 'Refresh the report before reviewing again';
  end if;

  next_status := case when review_action = 'verify' then 'verified' else 'rejected' end;

  return query
    update public.waste_reports r
    set status = next_status,
      public_lat = case when next_status = 'verified' then round(saved.lat::numeric, 3)::double precision end,
      public_lng = case when next_status = 'verified' then round(saved.lng::numeric, 3)::double precision end,
      version = r.version + 1,
      updated_at = clock_timestamp()
    where r.id = report_id
    returning r.status, r.version;
end
$$;

create function public.submit_report(
  id uuid,
  category text,
  severity text,
  description text,
  lat double precision,
  lng double precision,
  station_id uuid default null
)
returns public.waste_reports
language sql
security invoker
set search_path = ''
as $$
  select * from private.submit_report($1, $2, $3, $4, $5, $6, $7)
$$;

create function public.review_report(id uuid, expected_version integer, action text)
returns table (status text, version integer)
language sql
security invoker
set search_path = ''
as $$
  select * from private.review_report($1, $2, $3)
$$;

revoke all on function private.require_community_role(text) from public, anon, authenticated;

revoke all on function private.submit_report(uuid, text, text, text, double precision, double precision, uuid),
  public.submit_report(uuid, text, text, text, double precision, double precision, uuid),
  private.review_report(uuid, integer, text), public.review_report(uuid, integer, text)
from public, anon, authenticated;

grant execute on function private.submit_report(uuid, text, text, text, double precision, double precision, uuid),
  public.submit_report(uuid, text, text, text, double precision, double precision, uuid),
  private.review_report(uuid, integer, text), public.review_report(uuid, integer, text)
to authenticated;

create function private.notify_public_report_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send('{}'::jsonb, 'city_layers_changed', 'heatgrid-public-city', false);
  end if;
  return null;
end
$$;

revoke all on function private.notify_public_report_change() from public, anon, authenticated;

create trigger waste_reports_public_status_refresh
after update of status on public.waste_reports
for each row
when (old.status is distinct from new.status and new.status in ('verified', 'scheduled', 'resolved'))
execute function private.notify_public_report_change();

commit;
