begin;
-- Supabase Auth owns passwords and signs sessions. Never trust a role from user metadata.
create function private.new_citizen() returns trigger language plpgsql security definer set search_path='' as $$
declare alias_name text:=btrim(new.raw_user_meta_data->>'display_name');
begin
 if new.raw_user_meta_data->>'heatgrid_signup' is distinct from 'citizen' then return new; end if;
 insert into public.profiles(user_id,role) values(new.id,'citizen') on conflict do nothing;
 if found and length(alias_name) between 2 and 60 and alias_name !~ '[@<>[:cntrl:]]' then
   insert into public.citizen_settings(user_id,display_name) values(new.id,alias_name);
 end if;
 return new;
end $$;
revoke all on function private.new_citizen() from public,anon,authenticated;
create trigger heatgrid_new_citizen after insert on auth.users for each row execute function private.new_citizen();

-- Keep the proposal separate from the private report. The original report owns fieldwork.
create table private.proposal_links(
 proposal uuid primary key references private.civic_cases(id),
 report uuid not null references public.waste_reports(id),
 published uuid unique references public.cleanup_events(id)
);
alter table private.proposal_links enable row level security;
revoke all on private.proposal_links from public,anon,authenticated;
create index proposal_report on private.proposal_links(report);

create function private.linked_action(cmd text,payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 target uuid:=(payload->>'id')::uuid;
 source_id uuid:=nullif(payload->>'sourceReport','')::uuid;
 proposal_row private.civic_cases;
 report_row private.civic_cases;
 link private.proposal_links;
begin
 if cmd='Propose' and source_id is not null then
   perform private.civic_act(cmd,payload);
   perform 1 from private.civic_cases where report=source_id and phase='Verified' and event is null for share;
   if not found then raise sqlstate 'PT409' using message='Choose a verified report that still needs a cleanup.';end if;
   insert into private.proposal_links(proposal,report) values(target,source_id);
   return target;
 end if;
 select * into link from private.proposal_links where proposal=target;
 if not found then return private.civic_act(cmd,payload);end if;
 if link.published is not null then raise sqlstate 'PT409' using message='Manage work from the linked event.';end if;
 if cmd is distinct from 'Publish' then return private.civic_act(cmd,payload);end if;
 if private.is_admin() is not true then raise insufficient_privilege;end if;
 select * into proposal_row from private.civic_cases where id=target for update;
 if proposal_row.phase<>'Pending Review' or proposal_row.revision is distinct from (payload->>'revision')::int
 then raise sqlstate 'PT409' using message='Refresh the proposal before approving.';end if;
 select * into report_row from private.civic_cases where report=link.report for update;
 if not found or report_row.phase<>'Verified' or report_row.event is not null
 then raise sqlstate 'PT409' using message='The linked report is no longer available for scheduling.';end if;
 perform private.civic_act('Publish',payload||jsonb_build_object('id',report_row.id,'revision',report_row.revision));
 update private.proposal_links set published=(select event from private.civic_cases where report=link.report)
 where proposal=target returning * into link;
 update private.civic_cases set phase='Cleanup Scheduled',revision=revision+1,updated=clock_timestamp()
 where id=target returning * into proposal_row;
 perform private.civic_record(proposal_row,'Published',null,jsonb_build_object('report',link.report,'event',link.published));
 return target;
end $$;
create or replace function public.civic_act(cmd text,payload jsonb) returns uuid language sql security invoker set search_path='' as $$select private.linked_action(cmd,payload)$$;
revoke all on function private.civic_act(text,jsonb), private.linked_action(text,jsonb) from public,anon,authenticated;
grant execute on function private.linked_action(text,jsonb) to authenticated;

create function private.proposal_outcome() returns trigger language plpgsql security definer set search_path='' as $$
declare j private.civic_cases;
begin
 update private.civic_cases set phase=initcap(new.status),revision=revision+1,updated=clock_timestamp()
 where id=(select proposal from private.proposal_links where published=new.id) returning * into j;
 if found then perform private.civic_record(j,initcap(new.status),null,jsonb_build_object('event',new.id));end if;
 return new;
end $$;
revoke all on function private.proposal_outcome() from public,anon,authenticated;
create trigger linked_event_outcome after update of status on public.cleanup_events for each row
 when (new.status<>old.status and new.status in ('cancelled','completed')) execute function private.proposal_outcome();

-- Show only category, severity, day and stage for unpublished reports.
create function private.report_directory() returns jsonb language sql stable security definer set search_path='' as $$
 select case when exists(select 1 from public.profiles where user_id=auth.uid() and role in ('citizen','admin')) then
 jsonb_build_object(
 'directory',coalesce((select jsonb_agg(jsonb_build_object(
 'id',case when r.status in ('verified','scheduled','resolved') then r.id end,
 'title',initcap(replace(r.category,'_',' ')),'severity',initcap(r.severity),
 'day',(r.created_at at time zone 'Asia/Karachi')::date,'phase',c.phase,'demo',r.is_demo,
 'area',case when r.public_lat is not null then coalesce(s.area,'Karachi') end,
 'lat',r.public_lat,'lng',r.public_lng) order by r.created_at desc)
 from public.waste_reports r join private.civic_cases c on c.report=r.id left join public.stations s on s.id=r.station_id),'[]'::jsonb),
 'links',(select jsonb_agg(jsonb_build_object('proposal',l.proposal,'report',l.report,'event',l.published))
 from private.proposal_links l join private.civic_cases j on j.id=l.proposal
 where private.is_admin() or j.owner_id=auth.uid()))
 else '{}'::jsonb end
$$;
revoke all on function private.report_directory() from public,anon,authenticated;
grant execute on function private.report_directory() to authenticated,anon;
create or replace function public.civic_view() returns jsonb language sql stable security invoker set search_path='' as $$
 select private.civic_view() || private.report_directory()
$$;
notify pgrst,'reload schema';
commit;
