begin;

create function private.create_cleanup(
  cleanup_id uuid, linked_report_id uuid, expected_report_version integer, cleanup_title text,
  cleanup_venue text, venue_lat double precision, venue_lng double precision,
  cleanup_starts_at timestamptz, cleanup_ends_at timestamptz, cleanup_capacity integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.require_community_role('admin');
  normalized_title text := regexp_replace(cleanup_title, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  normalized_venue text := regexp_replace(cleanup_venue, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  saved_report public.waste_reports;
  saved_event public.cleanup_events;
begin
  if cleanup_id is null or linked_report_id is null or expected_report_version is null or expected_report_version < 1
    or normalized_title is null or char_length(normalized_title) not between 1 and 100
    or normalized_venue is null or char_length(normalized_venue) not between 1 and 200
    or venue_lat is null or venue_lat not between 24.70 and 25.20
    or venue_lng is null or venue_lng not between 66.85 and 67.35
    or cleanup_starts_at is null or cleanup_ends_at is null
    or not isfinite(cleanup_starts_at) or not isfinite(cleanup_ends_at) or cleanup_ends_at <= cleanup_starts_at
    or cleanup_capacity is null or cleanup_capacity < 1 then
    raise sqlstate 'PT400' using message = 'Provide a valid cleanup venue, time and capacity';
  end if;

  select r.* into saved_report from public.waste_reports r where r.id = linked_report_id for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Report not found';
  end if;

  select e.* into saved_event from public.cleanup_events e where e.id = cleanup_id;
  if found then
    if saved_event.report_id is distinct from linked_report_id or saved_event.organizer_id is distinct from actor
      or saved_event.title is distinct from normalized_title or saved_event.venue is distinct from normalized_venue
      or saved_event.lat is distinct from venue_lat or saved_event.lng is distinct from venue_lng
      or saved_event.starts_at is distinct from cleanup_starts_at or saved_event.ends_at is distinct from cleanup_ends_at
      or saved_event.capacity is distinct from cleanup_capacity then
      raise sqlstate 'PT409' using message = 'The cleanup action ID is already in use';
    end if;
    return jsonb_build_object('event', to_jsonb(saved_event), 'report', to_jsonb(saved_report));
  end if;

  if saved_report.status <> 'verified' or saved_report.version <> expected_report_version then
    raise sqlstate 'PT409' using message = 'Refresh and select a verified report';
  end if;
  if cleanup_starts_at <= clock_timestamp() then
    raise sqlstate 'PT400' using message = 'Set a future start time';
  end if;

  insert into public.cleanup_events (
    id, report_id, organizer_id, title, venue, lat, lng, starts_at, ends_at, capacity, is_demo
  )
  values (
    cleanup_id, linked_report_id, actor, normalized_title, normalized_venue, venue_lat, venue_lng,
    cleanup_starts_at, cleanup_ends_at, cleanup_capacity, saved_report.is_demo
  )
  on conflict do nothing
  returning * into saved_event;

  if not found then
    raise sqlstate 'PT409' using message = 'The cleanup action ID or report is already in use';
  end if;

  update public.waste_reports r
  set status = 'scheduled', version = r.version + 1, updated_at = clock_timestamp()
  where r.id = linked_report_id
  returning r.* into saved_report;

  return jsonb_build_object('event', to_jsonb(saved_event), 'report', to_jsonb(saved_report));
end
$$;

create function private.set_participation(target_event_id uuid, participation_action text)
returns table (state text, joined_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := private.require_community_role('citizen');
  event public.cleanup_events;
  current_state text;
  target_state text;
  current_count integer;
  changed_at timestamptz;
begin
  if target_event_id is null or participation_action is null or participation_action not in ('join', 'leave') then
    raise sqlstate 'PT400' using message = 'Choose join or leave for a valid cleanup';
  end if;

  select e.* into event from public.cleanup_events e where e.id = target_event_id for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Cleanup not found';
  end if;

  select p.state into current_state
  from public.cleanup_participants p where p.event_id = target_event_id and p.user_id = actor;

  select count(*)::integer into current_count
  from public.cleanup_participants p where p.event_id = target_event_id and p.state = 'joined';

  target_state := case when participation_action = 'join' then 'joined' else 'withdrawn' end;
  if coalesce(current_state, 'withdrawn') = target_state then
    return query select target_state, current_count;
    return;
  end if;

  changed_at := clock_timestamp();
  if event.status <> 'scheduled' or event.starts_at <= changed_at then
    raise sqlstate 'PT409' using message = 'Participation is closed for this cleanup';
  end if;

  if target_state = 'joined' then
    if current_count >= event.capacity then
      raise sqlstate 'PT409' using message = 'This cleanup is full';
    end if;
    insert into public.cleanup_participants as p (event_id, user_id, state, joined_at, updated_at)
    values (target_event_id, actor, 'joined', changed_at, changed_at)
    on conflict (event_id, user_id) do update
    set state = excluded.state, joined_at = excluded.joined_at, updated_at = excluded.updated_at;

    current_count := current_count + 1;
  else
    update public.cleanup_participants p
    set state = 'withdrawn', updated_at = changed_at
    where p.event_id = target_event_id and p.user_id = actor;

    current_count := current_count - 1;
  end if;

  update public.cleanup_events e set updated_at = changed_at where e.id = target_event_id;
  perform private.notify_public_cleanup_change();
  return query select target_state, current_count;
end
$$;

create function private.notify_public_cleanup_change()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if pg_catalog.to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send('{}'::jsonb, 'city_layers_changed', 'heatgrid-public-city', false);
  end if;
end
$$;

create function private.manage_cleanup(target_event_id uuid, expected_version integer, lifecycle_action text, supplied_summary text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  event public.cleanup_events;
  report public.waste_reports;
  normalized_summary text := regexp_replace(supplied_summary, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  changed_at timestamptz;
begin
  perform private.require_community_role('admin');

  if target_event_id is null or expected_version is null or expected_version < 1
    or lifecycle_action is null or lifecycle_action not in ('cancel', 'complete')
    or (lifecycle_action = 'complete' and (normalized_summary is null or char_length(normalized_summary) not between 1 and 500))
    or (lifecycle_action = 'cancel' and supplied_summary is not null) then
    raise sqlstate 'PT400' using message = 'Provide a valid action and a completion summary when required';
  end if;

  select e.* into event from public.cleanup_events e where e.id = target_event_id for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Cleanup not found';
  end if;
  if event.version <> expected_version or event.status <> 'scheduled' then
    raise sqlstate 'PT409' using message = 'Refresh the scheduled cleanup before changing it';
  end if;

  select r.* into report from public.waste_reports r where r.id = event.report_id for update;
  if not found or report.status <> 'scheduled' then
    raise sqlstate 'PT409' using message = 'The linked report is no longer scheduled';
  end if;
  changed_at := clock_timestamp();
  if lifecycle_action = 'complete' and changed_at < event.starts_at then
    raise sqlstate 'PT409' using message = 'Completion is available once the cleanup has started';
  end if;

  update public.cleanup_events e
  set status = case when lifecycle_action = 'complete' then 'completed' else 'cancelled' end,
    summary = normalized_summary, version = e.version + 1, updated_at = changed_at
  where e.id = target_event_id
  returning e.* into event;

  update public.waste_reports r
  set status = case when lifecycle_action = 'complete' then 'resolved' else 'verified' end,
    version = r.version + 1, updated_at = changed_at
  where r.id = event.report_id
  returning r.* into report;

  return jsonb_build_object('event', to_jsonb(event), 'report', to_jsonb(report));
end
$$;

create function public.create_cleanup(
  id uuid, report_id uuid, expected_report_version integer, title text, venue text,
  lat double precision, lng double precision, starts_at timestamptz, ends_at timestamptz, capacity integer
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.create_cleanup($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
$$;

create function public.set_participation(event_id uuid, action text)
returns table (state text, joined_count integer)
language sql
security invoker
set search_path = ''
as $$
  select * from private.set_participation($1, $2)
$$;

create function public.manage_cleanup(id uuid, expected_version integer, action text, summary text default null)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.manage_cleanup($1, $2, $3, $4)
$$;

revoke all on function private.notify_public_cleanup_change() from public, anon, authenticated;

revoke all on function
  private.create_cleanup(uuid, uuid, integer, text, text, double precision, double precision, timestamptz, timestamptz, integer),
  public.create_cleanup(uuid, uuid, integer, text, text, double precision, double precision, timestamptz, timestamptz, integer),
  private.set_participation(uuid, text), public.set_participation(uuid, text),
  private.manage_cleanup(uuid, integer, text, text), public.manage_cleanup(uuid, integer, text, text)
from public, anon, authenticated;

grant execute on function
  private.create_cleanup(uuid, uuid, integer, text, text, double precision, double precision, timestamptz, timestamptz, integer),
  public.create_cleanup(uuid, uuid, integer, text, text, double precision, double precision, timestamptz, timestamptz, integer),
  private.set_participation(uuid, text), public.set_participation(uuid, text),
  private.manage_cleanup(uuid, integer, text, text), public.manage_cleanup(uuid, integer, text, text)
to authenticated;

commit;
