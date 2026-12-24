begin;

grant select on public.waste_reports, public.cleanup_events, public.cleanup_participants, public.report_evidence
to authenticated;

create policy waste_reports_authorized_read on public.waste_reports
for select to authenticated using (
  (select private.is_admin())
  or reporter_id = (
    select p.user_id from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'citizen'
  )
);

create policy cleanup_events_admin_read on public.cleanup_events
for select to authenticated using ((select private.is_admin()));

create policy cleanup_participants_authorized_read on public.cleanup_participants
for select to authenticated using (
  (select private.is_admin())
  or user_id = (
    select p.user_id from public.profiles p
    where p.user_id = (select auth.uid()) and p.role = 'citizen'
  )
);

create policy report_evidence_authorized_read on public.report_evidence
for select to authenticated using (
  (select private.is_admin())
  or exists (
    select 1 from public.waste_reports r
    where r.id = report_evidence.report_id and r.reporter_id = (select auth.uid())
  )
);

grant usage on schema private to anon;

create function private.get_city_layers(
  selected_report_id uuid,
  selected_cleanup_id uuid,
  selected_report_category text,
  selected_report_severity text,
  selected_report_statuses text[],
  selected_cleanup_statuses text[]
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'category', r.category, 'severity', r.severity, 'status', r.status,
        'lat', r.public_lat, 'lng', r.public_lng, 'createdAt', r.created_at,
        'updatedAt', r.updated_at, 'isDemo', r.is_demo
      ) order by r.created_at desc, r.id)
      from public.waste_reports r
      where r.status in ('verified', 'scheduled', 'resolved')
        and r.public_lat is not null and r.public_lng is not null
        and (selected_report_id is null or r.id = selected_report_id)
        and (selected_report_category is null or r.category = selected_report_category)
        and (selected_report_severity is null or r.severity = selected_report_severity)
        and (
          (selected_report_statuses is null and (selected_report_id is not null or r.status in ('verified', 'scheduled')))
          or r.status = any(selected_report_statuses)
        )
    ), '[]'::jsonb),
    'cleanups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'reportId', e.report_id, 'title', e.title, 'venue', e.venue, 'lat', e.lat, 'lng', e.lng,
        'startsAt', e.starts_at, 'endsAt', e.ends_at, 'capacity', e.capacity, 'status', e.status,
        'summary', e.summary, 'isDemo', e.is_demo,
        'joinedCount', (select count(*) from public.cleanup_participants p where p.event_id = e.id and p.state = 'joined')
      ) order by e.starts_at, e.id)
      from public.cleanup_events e
      where (selected_cleanup_id is null or e.id = selected_cleanup_id)
        and (
          (selected_cleanup_statuses is null and (selected_cleanup_id is not null or e.status = 'scheduled'))
          or e.status = any(selected_cleanup_statuses)
        )
    ), '[]'::jsonb)
  )
$$;

create function public.get_city_layers(
  report_id uuid default null,
  cleanup_id uuid default null,
  report_category text default null,
  report_severity text default null,
  report_statuses text[] default null,
  cleanup_statuses text[] default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.get_city_layers($1, $2, $3, $4, $5, $6)
$$;

revoke all on function private.get_city_layers(uuid, uuid, text, text, text[], text[]),
  public.get_city_layers(uuid, uuid, text, text, text[], text[])
from public, anon, authenticated;

grant execute on function private.get_city_layers(uuid, uuid, text, text, text[], text[]),
  public.get_city_layers(uuid, uuid, text, text, text[], text[])
to anon, authenticated;

commit;
