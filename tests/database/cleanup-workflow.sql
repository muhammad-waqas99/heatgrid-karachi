begin;

insert into auth.users (id) values
  ('84000000-0000-4000-8000-000000000001'),
  ('84000000-0000-4000-8000-000000000002'),
  ('84000000-0000-4000-8000-000000000003');

insert into public.profiles (user_id, role) values
  ('84000000-0000-4000-8000-000000000001', 'admin'),
  ('84000000-0000-4000-8000-000000000002', 'citizen'),
  ('84000000-0000-4000-8000-000000000003', 'citizen');

insert into public.waste_reports
  (id, reporter_id, category, severity, description, lat, lng, public_lat, public_lng, status, version)
values (
  '84000000-0000-4000-8000-000000000010', '84000000-0000-4000-8000-000000000002',
  'illegal_dumping', 'low', 'Waste by a public path', 24.8609, 67.0301, 24.861, 67.030, 'verified', 2
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  event_id constant uuid := '84000000-0000-4000-8000-000000000020';
  report_id constant uuid := '84000000-0000-4000-8000-000000000010';
  starts timestamptz := now() + interval '1 day';
  ends_at timestamptz := now() + interval '1 day 1 hour';
  saved jsonb;
begin
  begin
    perform public.create_cleanup(event_id, report_id, 1, 'Cleanup', 'Public entrance', 24.861, 67.03, starts, ends_at, 1);
    raise exception 'A stale report version created a cleanup';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.create_cleanup(event_id, report_id, 2, 'Cleanup', 'Public entrance', 24.861, 67.03, starts, starts, 1);
    raise exception 'A cleanup was created with invalid dates';
  exception when sqlstate 'PT400' then null;
  end;

  saved := public.create_cleanup(event_id, report_id, 2, 'Cleanup', 'Public entrance', 24.861, 67.03, starts, ends_at, 1);
  if saved #>> '{event,status}' <> 'scheduled' or saved #>> '{report,status}' <> 'scheduled'
    or saved #>> '{report,version}' <> '3'
    or saved is distinct from public.create_cleanup(event_id, report_id, 2, 'Cleanup', 'Public entrance', 24.861, 67.03, starts, ends_at, 1) then
    raise exception 'Create did not atomically schedule both records or replay cleanly';
  end if;

  begin
    perform public.create_cleanup(event_id, report_id, 2, 'Changed title', 'Public entrance', 24.861, 67.03, starts, ends_at, 1);
    raise exception 'A changed create retry was accepted';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.create_cleanup('84000000-0000-4000-8000-000000000021', report_id, 3, 'Cleanup', 'Public entrance', 24.861, 67.03, starts, ends_at, 1);
    raise exception 'A second active cleanup was created';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.manage_cleanup(event_id, 1, 'complete', 'Summary');
    raise exception 'A future cleanup completed';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.set_participation(event_id, 'join');
    raise exception 'An admin joined as a citizen';
  exception when sqlstate '42501' then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000002"}', true);

do $$
declare
  target constant uuid := '84000000-0000-4000-8000-000000000020';
  membership record;
begin
  begin
    perform public.manage_cleanup(target, 1, 'cancel');
    raise exception 'A citizen cancelled a cleanup';
  exception when sqlstate '42501' then null;
  end;
  select * into membership from public.set_participation(target, 'leave');
  if membership.state <> 'withdrawn' or membership.joined_count <> 0
    or exists (select 1 from public.cleanup_participants where event_id = target) then
    raise exception 'Leaving without a membership created history';
  end if;

  select * into membership from public.set_participation(target, 'join');
  if membership.state <> 'joined' or membership.joined_count <> 1 then
    raise exception 'First join did not reserve the slot';
  end if;
  select * into membership from public.set_participation(target, 'join');
  if membership.state <> 'joined' or membership.joined_count <> 1 then
    raise exception 'Repeat join was not idempotent at capacity';
  end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000003"}', true);

do $$
declare
  target constant uuid := '84000000-0000-4000-8000-000000000020';
begin
  if exists (select 1 from public.cleanup_participants where event_id = target) then
    raise exception 'One citizen can read another citizen membership';
  end if;
  begin
    perform public.set_participation(target, 'join');
    raise exception 'A second citizen overbooked the event';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000002"}', true);

do $$
declare
  target constant uuid := '84000000-0000-4000-8000-000000000020';
  membership record;
begin
  select * into membership from public.set_participation(target, 'leave');
  if membership.state <> 'withdrawn' or membership.joined_count <> 0 then
    raise exception 'Leaving did not free capacity';
  end if;
  select * into membership from public.set_participation(target, 'leave');
  if membership.state <> 'withdrawn' or membership.joined_count <> 0 then
    raise exception 'Repeat leave was not idempotent';
  end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000003"}', true);
select * from public.set_participation('84000000-0000-4000-8000-000000000020', 'join');

select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  target constant uuid := '84000000-0000-4000-8000-000000000020';
  linked_report constant uuid := '84000000-0000-4000-8000-000000000010';
  saved jsonb;
begin
  if (select count(*) from public.cleanup_participants where event_id = target) <> 2 then
    raise exception 'The admin roster lost membership history';
  end if;
  saved := public.manage_cleanup(target, 1, 'cancel');
  if saved #>> '{event,status}' <> 'cancelled' or saved #>> '{report,status}' <> 'verified'
    or saved #>> '{report,version}' <> '4'
    or (select count(*) from public.cleanup_participants where event_id = target) <> 2 then
    raise exception 'Cancellation did not restore the verified report and retain history';
  end if;
  perform public.create_cleanup('84000000-0000-4000-8000-000000000021', linked_report, 4, 'Cleanup', 'Public entrance',
    24.861, 67.03, now() + interval '1 day', now() + interval '2 days', 1);
end
$$;

reset role;
update public.cleanup_events set starts_at = now() - interval '1 minute'
where id = '84000000-0000-4000-8000-000000000021';

create function pg_temp.fail_cleanup_resolution()
returns trigger
language plpgsql
as $$
begin
  raise sqlstate 'PT418' using message = 'Test rollback during report resolution';
end
$$;

create trigger fail_cleanup_resolution before update of status on public.waste_reports
for each row when (new.id = '84000000-0000-4000-8000-000000000010' and new.status = 'resolved')
execute function pg_temp.fail_cleanup_resolution();

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  target constant uuid := '84000000-0000-4000-8000-000000000021';
begin
  begin
    perform public.manage_cleanup(target, 1, 'complete', 'Removed litter');
    raise exception 'The forced report update failure did not abort completion';
  exception when sqlstate 'PT418' then null;
  end;

  if not exists (select 1 from public.cleanup_events where id = target and status = 'scheduled' and version = 1 and summary is null)
    or not exists (select 1 from public.waste_reports where id = '84000000-0000-4000-8000-000000000010' and status = 'scheduled' and version = 5) then
    raise exception 'A partial completion survived the failed transaction';
  end if;
end
$$;

reset role;
drop trigger fail_cleanup_resolution on public.waste_reports;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000003"}', true);

do $$
begin
  begin
    perform public.set_participation('84000000-0000-4000-8000-000000000021', 'join');
    raise exception 'A citizen joined after start';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000001"}', true);

do $$
declare
  target constant uuid := '84000000-0000-4000-8000-000000000021';
  saved jsonb;
begin
  begin
    perform public.manage_cleanup(target, 1, 'complete', E'\n\t');
    raise exception 'A cleanup completed without a summary';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.manage_cleanup(target, 2, 'complete', 'Removed litter');
    raise exception 'A stale cleanup version was accepted';
  exception when sqlstate 'PT409' then null;
  end;
  saved := public.manage_cleanup(target, 1, 'complete', 'Removed litter');
  if saved #>> '{event,status}' <> 'completed' or saved #>> '{event,summary}' <> 'Removed litter'
    or saved #>> '{report,status}' <> 'resolved' or saved #>> '{report,version}' <> '6' then
    raise exception 'Completion did not atomically resolve the linked report';
  end if;
end
$$;

reset role;
set local role anon;

do $$
declare
  projection jsonb := public.get_city_layers(cleanup_id => '84000000-0000-4000-8000-000000000021') #> '{cleanups,0}';
begin
  if projection is null or projection ->> 'status' <> 'completed'
    or projection ?| array['organizerId', 'organizer_id', 'participants', 'roster', 'userId'] then
    raise exception 'The completed event is missing or its public projection leaks participants';
  end if;
  if pg_catalog.has_function_privilege(current_user, 'public.set_participation(uuid,text)', 'EXECUTE') then
    raise exception 'Guest can use the participation RPC';
  end if;
end
$$;

reset role;
rollback;
