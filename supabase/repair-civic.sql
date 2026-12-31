-- Supabase SQL Editor. Run on the existing HeatGrid project after migration 016.
-- Install only missing evidence and civic objects. Stop on partial installs.
begin;
select pg_advisory_xact_lock(hashtext('heatgrid.civic.install'));
do $repair$
begin
 if to_regprocedure('private.check_evidence_slot()') is null then
   if to_regprocedure('public.expired_evidence()') is not null then
     raise exception 'Partial evidence migration detected. Inspect 017 first.';
   end if;
   execute $evidence$

-- Only the trusted decoder writes files. Attachment, read and immediate
-- cleanup still use the caller's identity and 013's transaction locks.
drop policy if exists heatgrid_evidence_upload on storage.objects;
drop index if exists public.report_evidence_before_report_idx;
create function private.check_evidence_slot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- attach_evidence already serializes inserts on the parent report.
  if new.kind = 'before' and (select count(*) from public.report_evidence
      where report_id = new.report_id and kind = 'before') >= 3 then
    raise sqlstate 'PT409' using message = 'Three site photos are already attached';
  end if;
  if not exists (select 1 from storage.objects where bucket_id='heatgrid-evidence'
      and name=new.storage_path and created_at > clock_timestamp() - interval '15 minutes') then
    raise sqlstate 'PT409' using message = 'Upload expired';
  end if;
  return new;
end $$;
revoke all on function private.check_evidence_slot() from public, anon, authenticated;
create trigger evidence_slot before insert on public.report_evidence
for each row execute function private.check_evidence_slot();

-- An interrupted upload expires well before the sweeper can select it.
-- Delete via the Storage API, never by deleting storage.objects rows.
create function public.expired_evidence() returns table(path text)
language sql security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id='heatgrid-evidence' and o.created_at < now()-interval '1 hour'
  and not exists(select 1 from public.report_evidence e where e.storage_path=o.name)
  order by o.created_at limit 100
$$;
revoke all on function public.expired_evidence() from public,anon,authenticated;
grant execute on function public.expired_evidence() to service_role;

$evidence$;
 end if;
 if to_regclass('private.civic_cases') is null and to_regprocedure('public.civic_view()') is null then
   execute $civic$

-- Preserve the public five-state map projection. Workflow and exact positions stay private.
alter table public.cleanup_events alter column report_id drop not null;
create table private.civic_cases(
 id uuid primary key, report uuid unique references public.waste_reports(id),
 owner_id uuid not null references public.profiles(user_id),
 kind text not null check(kind in ('Report','Proposal','Event')),
 title text not null check(length(btrim(title)) between 2 and 100),
 place text not null check(length(btrim(place)) between 2 and 200),
 detail text not null check(length(detail) between 1 and 500),
 lat double precision not null check(lat between 24.70 and 25.20),
 lng double precision not null check(lng between 66.85 and 67.35),
 suggested timestamptz check(isfinite(suggested)),
 phase text not null check(phase in ('Pending Review','Additional Information Required','Verified','Assigned','Cleanup Scheduled','In Progress','Awaiting Final Approval','Resolved','Rejected','Reopened','Completed','Cancelled')),
 staff uuid references public.profiles(user_id), duplicate_of uuid references public.waste_reports(id),
 event uuid unique references public.cleanup_events(id),
 instructions text check(length(instructions)<=500), organizer text check(length(organizer) between 2 and 80),
 revision integer not null default 1, round_no integer not null default 0,
 updated timestamptz not null default clock_timestamp()
);
create index civic_owner on private.civic_cases(owner_id);
create index civic_staff on private.civic_cases(staff);
create table private.civic_log(
 seq bigint generated always as identity primary key, job uuid not null references private.civic_cases(id),
 actor uuid references public.profiles(user_id), verb text not null, phase text not null,
 note text check(length(note)<=500), changes jsonb not null default '{}', at timestamptz not null default clock_timestamp()
);
create index civic_history on private.civic_log(job,seq);
create index civic_log_event on private.civic_log ((changes->'case'->>'event'),seq);
create table private.civic_inbox(
 recipient uuid references public.profiles(user_id), entry bigint references private.civic_log(seq),
 primary key(recipient,entry)
);
create table private.civic_people(
 person uuid primary key references public.profiles(user_id), alias text not null check(length(btrim(alias)) between 2 and 60),
 consent boolean not null default false
);
create table private.civic_attendance(
 event uuid, participant uuid, present boolean not null, recorded_by uuid not null references public.profiles(user_id),
 at timestamptz not null default clock_timestamp(), primary key(event,participant),
 foreign key(event,participant) references public.cleanup_participants(event_id,user_id)
);
create table private.civic_files(
 path text primary key, event uuid references public.cleanup_events(id), approved boolean not null default false, job uuid not null references private.civic_cases(id), round_no integer not null,
 actor uuid not null references public.profiles(user_id), kind text not null check(kind in ('Proposal','Completion','Cover')),
 at timestamptz not null default clock_timestamp()
);
do $$ declare t text;begin
 foreach t in array array['civic_cases','civic_log','civic_inbox','civic_people','civic_attendance','civic_files'] loop
 execute format('alter table private.%I enable row level security',t);
 execute format('revoke all on private.%I from public,anon,authenticated',t);
 end loop;
end $$;
create function private.civic_name(person_id uuid) returns text language sql stable security definer set search_path='' as $$
 select coalesce(n.alias,s.display_name,case p.role when 'admin' then 'City operations' when 'operator' then coalesce(st.name,'Station')||' operator' else 'Citizen' end)
 from public.profiles p left join private.civic_people n on n.person=p.user_id
 left join public.citizen_settings s on s.user_id=p.user_id left join public.stations st on st.id=p.station_id
 where p.user_id=person_id
$$;
create function private.civic_record(j private.civic_cases,action_name text,feedback text default null,delta jsonb default '{}',individual uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare k bigint;
begin
 insert into private.civic_log(job,actor,verb,phase,note,changes) values(j.id,auth.uid(),action_name,j.phase,feedback,delta) returning seq into k;
 insert into private.civic_inbox(recipient,entry)
 select distinct x,k from (
 select individual x union all select j.owner_id where individual is null
 union all select j.staff where individual is null
 union all select user_id from public.cleanup_participants where event_id=j.event and state='joined' and individual is null and action_name in ('Rescheduled','Cancelled','Work started','Approved','Coordinator assigned')
 ) recipients where x is not null;
end $$;

create function private.civic_report_sync() returns trigger language plpgsql security definer set search_path='' as $$
declare j private.civic_cases; label text;
begin
 label:=case new.status when 'pending' then 'Pending Review' when 'verified' then 'Verified' when 'scheduled' then 'Cleanup Scheduled' else initcap(new.status) end;
 if tg_op='INSERT' then
 if not new.is_demo and new.status='pending' then
 perform pg_advisory_xact_lock(hashtextextended(new.reporter_id::text,1));
 if exists(select 1 from public.waste_reports x where x.reporter_id=new.reporter_id and x.id<>new.id
 and x.created_at>=clock_timestamp()-interval '5 minutes' and x.category=new.category and lower(btrim(x.description))=lower(btrim(new.description))
 and x.lat=new.lat and x.lng=new.lng) then raise sqlstate 'PT409' using message='This report was already submitted';end if;
 end if;
 insert into private.civic_cases(id,report,owner_id,kind,title,place,detail,lat,lng,phase,updated)
 values(new.id,new.id,new.reporter_id,'Report',initcap(replace(new.category,'_',' ')),coalesce((select name from public.stations where id=new.station_id),'Karachi'),new.description,new.lat,new.lng,label,new.updated_at) returning * into j;
 perform private.civic_record(j,'Submitted');
 elsif old.status is distinct from new.status then
 select * into j from private.civic_cases where report=new.id for update;
 -- New RPC updates the case first. Only legacy verification, scheduling and cancellation can advance it here.
 if j.phase=label or (j.phase='Reopened' and new.status='pending') then return new;end if;
 if label='Verified' and j.phase in ('Pending Review','Cleanup Scheduled') then
 update private.civic_cases set phase=label,revision=revision+1,updated=clock_timestamp(),event=null,staff=null where id=j.id returning * into j;
 elsif label='Cleanup Scheduled' and j.phase='Verified' then
 update private.civic_cases set phase=label,event=(select id from public.cleanup_events where report_id=new.id and status='scheduled'),revision=revision+1,updated=clock_timestamp() where id=j.id returning * into j;
 else raise sqlstate 'PT409' using message='Use the civic review process with feedback and evidence';end if;
 perform private.civic_record(j,label);
 end if;
 return new;
end $$;
insert into private.civic_cases(id,report,owner_id,kind,title,place,detail,lat,lng,phase,updated,event)
select r.id,r.id,r.reporter_id,'Report',initcap(replace(r.category,'_',' ')),coalesce(s.name,'Karachi'),r.description,r.lat,r.lng,
 case r.status when 'pending' then 'Pending Review' when 'scheduled' then 'Cleanup Scheduled' else initcap(r.status) end,r.updated_at,
 (select id from public.cleanup_events where report_id=r.id and status in ('scheduled','completed') order by created_at desc limit 1)
 from public.waste_reports r left join public.stations s on s.id=r.station_id;
insert into private.civic_log(job,verb,phase,at) select report_id,'Recorded status',case status when 'pending' then 'Pending Review' when 'scheduled' then 'Cleanup Scheduled' else initcap(status) end,changed_at from public.report_status_history order by changed_at;
insert into private.civic_log(job,verb,phase,at)
 select id,'Submitted',phase,updated from private.civic_cases c where not exists(select 1 from private.civic_log where job=c.id);
create trigger civic_report_sync after insert or update of status on public.waste_reports for each row execute function private.civic_report_sync();
-- Add a private landmark in the same transaction as the existing idempotent submission.
create function public.submit_civic_report(id uuid,category text,severity text,description text,lat double precision,lng double precision,landmark text,station_id uuid default null)
returns public.waste_reports language plpgsql security definer set search_path='' as $$
declare saved public.waste_reports;
begin
 if length(coalesce(btrim(landmark),'')) not between 2 and 100 then raise sqlstate 'PT400' using message='Choose a public landmark';end if;
 saved:=private.submit_report($1,$2,$3,$4,$5,$6,$8);
 update private.civic_cases j set place=btrim(landmark) where j.id=saved.id and j.owner_id=auth.uid() and j.revision=1 and j.phase='Pending Review'
 and j.place='Karachi';
 return saved;
end $$;
revoke all on function public.submit_civic_report(uuid,text,text,text,double precision,double precision,text,uuid) from public, anon;
grant execute on function public.submit_civic_report(uuid,text,text,text,double precision,double precision,text,uuid) to authenticated;
create function private.civic_event_sync() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.report_id is not null then
 update private.civic_cases set event=new.id where report=new.report_id and phase in ('Cleanup Scheduled','Resolved') and event is null and new.status<>'cancelled';
 end if;
 return new;
end $$;
create trigger civic_event_sync after insert on public.cleanup_events for each row execute function private.civic_event_sync();

create function private.civic_registration() returns trigger language plpgsql security definer set search_path='' as $$
declare j private.civic_cases;
begin
 select * into j from private.civic_cases where event=new.event_id;
 if found and (tg_op='INSERT' or new.state is distinct from old.state) then
 perform private.civic_record(j,case when new.state='joined' then 'Registration confirmed' else 'Registration withdrawn' end,null,jsonb_build_object('participant',new.user_id,'event',new.event_id),new.user_id);
 end if;
 return new;
end $$;
create trigger civic_registration after insert or update of state on public.cleanup_participants for each row execute function private.civic_registration();

-- Only the trusted image decoder writes objects. Linked files are excluded from orphan collection.
create or replace function public.expired_evidence() returns table(path text)
language sql security definer set search_path='' as $$
 select o.name from storage.objects o where o.bucket_id='heatgrid-evidence' and o.created_at<now()-interval '1 hour'
 and not exists(select 1 from public.report_evidence e where e.storage_path=o.name)
 and not exists(select 1 from private.civic_files f where f.path=o.name) order by o.created_at limit 100
$$;
create function private.civic_read(file_name text) returns boolean language sql security definer stable set search_path='' as $$
 select exists(select 1 from private.civic_files f join private.civic_cases j on j.id=f.job
 where f.path=file_name and (private.is_admin() or (j.owner_id=auth.uid() and (f.kind<>'Completion' or f.approved)) or (j.staff=auth.uid() and exists(select 1 from public.profiles where user_id=auth.uid() and role='operator'))
 or (f.kind='Cover' and f.event is not null)))
$$;
create policy civic_files_read on storage.objects for select to anon,authenticated using(bucket_id='heatgrid-evidence' and private.civic_read(name));

create function private.civic_act(cmd text, payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); role_name text; target uuid:=(payload->>'id')::uuid;
 j private.civic_cases; e public.cleanup_events; r public.waste_reports; before_state jsonb;
 reason text:=btrim(coalesce(payload->>'note','')); person uuid:=nullif(payload->>'person','')::uuid;
 title_in text:=btrim(payload->>'title'); venue_in text:=btrim(payload->>'place');
 d timestamptz:=(payload->>'start')::timestamptz; finish timestamptz:=(payload->>'end')::timestamptz;
 cap int:=(payload->>'capacity')::int; a double precision:=(payload->>'lat')::double precision; b double precision:=(payload->>'lng')::double precision;
 label text; dest text; admin boolean; worker boolean; citizen boolean; photo text:=payload->>'photo'; object_name text:=payload->>'path'; new_status text;
begin
 select role into role_name from public.profiles where user_id=u for share;
 if role_name is null then raise insufficient_privilege;end if;
 admin:=role_name='admin';citizen:=role_name='citizen';
 if cmd='Profile' then
 if length(coalesce(title_in,'')) not between 2 and 60 or title_in~'[@<>]' then raise sqlstate 'PT400' using message='Choose a display name without contact details';end if;
 insert into private.civic_people(person,alias,consent) values(u,title_in,coalesce((payload->>'consent')::boolean,false))
 on conflict on constraint civic_people_pkey do update set alias=excluded.alias,consent=excluded.consent;
 return u;
 end if;
 if cmd in ('Propose','Create') then
 if not ((citizen and cmd='Propose') or (admin and cmd='Create')) then raise insufficient_privilege;end if;
 if target is null or d is null or d<=clock_timestamp() or length(reason)<8 then raise sqlstate 'PT400' using message='Add a future date and a detailed description';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||lower(title_in),0));
 if exists(select 1 from private.civic_cases c where c.owner_id=u and lower(c.title)=lower(title_in) and c.suggested=d and phase not in ('Cancelled','Rejected')) then raise sqlstate 'PT409' using message='This submission already exists';end if;
 insert into private.civic_cases(id,owner_id,kind,title,place,detail,lat,lng,suggested,phase)
 values(target,u,case when citizen then 'Proposal' else 'Event' end,title_in,venue_in,reason,a,b,d,'Pending Review') returning * into j;
 perform private.civic_record(j,case when citizen then 'Proposed' else 'Created' end);
 if citizen then return target;end if;
 else
 select * into j from private.civic_cases where id=target for update;
 if not found or not(admin or (citizen and j.owner_id=u) or (role_name='operator' and j.staff is not distinct from u)) then raise insufficient_privilege;end if;
 if j.revision is distinct from (payload->>'revision')::integer then raise sqlstate 'PT409' using message='This item changed. Refresh and retry.';end if;
 end if;
 worker:=admin or coalesce(role_name='operator' and j.staff=u,false);
 if j.event is not null then select * into e from public.cleanup_events where id=j.event for update;end if;
 if j.report is not null then select * into r from public.waste_reports where id=j.report for update;end if;
 before_state:=jsonb_build_object('case',to_jsonb(j),'event',to_jsonb(e));
 if cmd in ('Reject','Duplicate','Request information','Respond','Resubmit','Reopen','Submit completion','Return','Approve','Cancel') and (length(regexp_replace(reason,'[[:space:]]','','g'))<8 or length(reason)>500) then
 raise sqlstate 'PT400' using message='Provide a clear reason or outcome (8–500 characters)';end if;
 if cmd in ('Photo check','Attach') then
 if not coalesce((photo='Completion' and worker and j.phase='In Progress') or
 (photo='Proposal' and j.kind='Proposal' and citizen and j.phase in ('Pending Review','Additional Information Required')) or
 (photo='Cover' and admin and j.event is not null and j.phase='Cleanup Scheduled'),false) then raise insufficient_privilege;end if;
 if (select count(*) from private.civic_files where job=j.id and kind=photo and round_no=j.round_no and event is not distinct from j.event)>=5 then raise sqlstate 'PT409' using message='Photo limit reached';end if;
 if cmd='Photo check' then return target;end if;
 if object_name is null or object_name !~ '^civic/[a-f0-9-]{36}\.jpg$' or not exists(
 select 1 from storage.objects o where o.name=object_name and o.bucket_id='heatgrid-evidence' and o.created_at>clock_timestamp()-interval '15 minutes'
 and o.metadata->>'mimetype'='image/jpeg' and (o.metadata->>'size')::bigint between 1 and 5242880
 and o.user_metadata->>'actor'=u::text and o.user_metadata->>'job'=target::text and o.user_metadata->>'kind'=photo and o.user_metadata->>'revision'=j.revision::text)
 then raise sqlstate 'PT400' using message='A validated image is required';end if;
 insert into private.civic_files(path,job,round_no,actor,kind,event) values(object_name,j.id,j.round_no,u,photo,j.event);
 perform private.civic_record(j,photo||' photo added',null,jsonb_build_object('path',object_name));
 return target;
 elsif cmd='Attendance' and worker and j.event is not null and j.phase in ('Cleanup Scheduled','In Progress') and e.starts_at<=now() then
 if not exists(select 1 from public.cleanup_participants where event_id=e.id and user_id=person and state='joined') then raise insufficient_privilege;end if;
 insert into private.civic_attendance(event,participant,present,recorded_by) values(e.id,person,(payload->>'present')::boolean,u)
 on conflict(event,participant) do update set present=excluded.present,recorded_by=u,at=clock_timestamp();
 perform private.civic_record(j,case when (payload->>'present')::boolean then 'Attended' else 'Absent' end,null,jsonb_build_object('participant',person,'event',e.id),person);
 return target;
 elsif cmd='Remove registration' and admin and j.phase='Cleanup Scheduled' and e.starts_at>now() then
 update public.cleanup_participants set state='withdrawn',updated_at=clock_timestamp() where event_id=e.id and user_id=person and state='joined';
 if not found then raise sqlstate 'PT409' using message='Registration no longer active';end if;return target;
 elsif cmd='Request information' and admin and j.phase in ('Pending Review','Reopened') then dest:='Additional Information Required';
 elsif cmd='Respond' and citizen and j.phase='Additional Information Required' then dest:='Pending Review';
 elsif cmd='Resubmit' and citizen and j.phase='Rejected' then dest:='Pending Review';j.duplicate_of:=null;
 elsif cmd='Reopen' and citizen and j.phase='Resolved' then dest:='Reopened';j.event:=null;j.staff:=null;
 elsif cmd in ('Reject','Duplicate') and admin and j.phase in ('Pending Review','Reopened','Additional Information Required') then
 if cmd='Duplicate' then
 if j.report is null or not exists(select 1 from public.waste_reports where id=person and id<>j.report and status in ('verified','scheduled','resolved')) then raise sqlstate 'PT400' using message='Select a verified original report';end if;
 j.duplicate_of:=person;
 end if;
 dest:='Rejected';
 elsif cmd='Verify' and admin and j.report is not null and j.phase in ('Pending Review','Reopened') then dest:='Verified';
 elsif cmd='Assign' and admin and j.phase in ('Verified','Assigned','Cleanup Scheduled') then
 if not exists(select 1 from public.profiles where user_id=person and role='operator' for share) then raise insufficient_privilege;end if;
 j.staff:=person;dest:=case when j.event is null then 'Assigned' else 'Cleanup Scheduled' end;
 if j.event is not null then label:='Coordinator assigned';end if;
 elsif cmd in ('Publish','Create','Reschedule') and admin and
 ((cmd='Reschedule' and j.phase='Cleanup Scheduled' and e.starts_at>now()) or
 (cmd<>'Reschedule' and (j.phase='Verified' or (j.phase='Pending Review' and j.report is null)))) then
 if d is null or d<=now() or not isfinite(d) or finish is null or finish<=d or cap is null or cap not between 1 and 10000 or length(coalesce(payload->>'organizer','')) not between 2 and 80 or length(coalesce(payload->>'instructions','')) not between 5 and 500 then
 raise sqlstate 'PT400' using message='Check schedule, capacity, organizer and meeting instructions';end if;
 j.instructions:=payload->>'instructions';j.organizer:=payload->>'organizer';
 if j.report is null then j.title:=title_in;j.place:=venue_in;j.lat:=a;j.lng:=b;end if;
 if cmd='Reschedule' then
 if cap<(select count(*) from public.cleanup_participants where event_id=e.id and state='joined') then raise sqlstate 'PT400' using message='Capacity is below registrations';end if;
 update public.cleanup_events set title=title_in,venue=venue_in,lat=a,lng=b,starts_at=d,ends_at=finish,capacity=cap,updated_at=clock_timestamp(),version=version+1 where id=e.id;
 label:='Rescheduled';
 else
 insert into public.cleanup_events(id,report_id,organizer_id,title,venue,lat,lng,starts_at,ends_at,capacity,is_demo)
 values(gen_random_uuid(),j.report,u,title_in,venue_in,a,b,d,finish,cap,coalesce(r.is_demo,false)) returning id into j.event;
 label:='Published';
 end if;
 dest:='Cleanup Scheduled';
 elsif cmd='Cancel' and admin and j.event is not null and j.phase in ('Cleanup Scheduled','In Progress') then
 update public.cleanup_events set status='cancelled',updated_at=clock_timestamp(),version=version+1 where id=e.id;
 perform private.civic_record(j,'Cancelled',reason,jsonb_build_object('event',e.id));
 dest:=case when j.report is null then 'Cancelled' else 'Verified' end;
 j.staff:=null;if j.report is not null then j.event:=null;end if;
 elsif cmd='Start' and worker and (j.phase='Assigned' or (j.phase='Cleanup Scheduled' and e.starts_at<=clock_timestamp())) then
 dest:='In Progress';label:='Work started';j.round_no:=j.round_no+1;
 elsif cmd='Submit completion' and worker and j.phase='In Progress' then
 if not exists(select 1 from private.civic_files where job=j.id and kind='Completion' and round_no=j.round_no) then raise sqlstate 'PT400' using message='Attach a new completion photo first';end if;
 if j.event is not null and exists(select 1 from public.cleanup_participants p where event_id=j.event and state='joined' and not exists(select 1 from private.civic_attendance where event=j.event and participant=p.user_id)) then raise sqlstate 'PT400' using message='Finish attendance first';end if;
 dest:='Awaiting Final Approval';
 elsif cmd='Return' and admin and j.phase='Awaiting Final Approval' then dest:='In Progress';j.round_no:=j.round_no+1;
 elsif cmd='Approve' and admin and j.phase='Awaiting Final Approval' then
 if j.event is not null then
 update public.cleanup_events set status='completed',summary=reason,updated_at=clock_timestamp(),version=version+1 where id=e.id and status='scheduled';
 if not found then raise sqlstate 'PT409' using message='Event no longer active';end if;
 end if;
 update private.civic_files set approved=true where job=j.id and round_no=j.round_no and kind='Completion';
 dest:=case when j.report is null then 'Completed' else 'Resolved' end;label:='Approved';
 else raise insufficient_privilege using message='This transition is unavailable';end if;
 update private.civic_cases set phase=dest,staff=j.staff,event=j.event,duplicate_of=j.duplicate_of,revision=revision+1,
 instructions=j.instructions,organizer=j.organizer,round_no=j.round_no,updated=clock_timestamp(),title=j.title,place=j.place,lat=j.lat,lng=j.lng
 where id=target returning * into j;
 if j.report is not null then
 new_status:=case when dest in ('Pending Review','Additional Information Required','Reopened') then 'pending'
 when dest='Rejected' then 'rejected' when dest='Resolved' then 'resolved' when j.event is not null then 'scheduled' else 'verified' end;
 update public.waste_reports set status=new_status,public_lat=case when new_status not in ('pending','rejected') then round(lat::numeric,3) end,
 public_lng=case when new_status not in ('pending','rejected') then round(lng::numeric,3) end,updated_at=j.updated,version=version+1 where id=j.report;
 end if;
 perform private.civic_record(j,coalesce(label,cmd),nullif(reason,''),jsonb_build_object('previous',before_state,'case',to_jsonb(j),'event',(select to_jsonb(ev) from public.cleanup_events ev where ev.id=j.event)));
 return target;
end $$;

create function private.civic_view() returns jsonb language sql stable security definer set search_path='' as $$
with me as (select * from public.profiles where user_id=auth.uid()),
visible as (select j.* from private.civic_cases j,me m where m.role='admin' or (m.role='citizen' and m.user_id=j.owner_id) or (m.role='operator' and j.staff=m.user_id))
select jsonb_build_object(
 'alias',(select alias from private.civic_people where person=auth.uid()),
 'consent',(select consent from private.civic_people where person=auth.uid()),
 'operators',(select jsonb_agg(jsonb_build_object('id',p.user_id,'name',private.civic_name(p.user_id))) from public.profiles p where p.role='operator' and private.is_admin()),
 'jobs',(select jsonb_agg(jsonb_build_object('id',j.id,'title',j.title,'place',j.place,'detail',j.detail,'lat',j.lat,'lng',j.lng,'kind',j.kind,'revision',j.revision,'phase',j.phase,
 'report',j.report,'event',j.event,'staff',private.civic_name(j.staff),'suggested',j.suggested,'organizer',j.organizer,'instructions',j.instructions,
 'reporter',case when private.is_admin() then private.civic_name(j.owner_id) end,
 'original',case when private.is_admin() then j.duplicate_of end,
 'history',(select jsonb_agg(jsonb_build_object('action',l.verb,'phase',l.phase,'note',l.note,'at',l.at,'by',case when private.is_admin() then private.civic_name(l.actor) else (select initcap(role) from public.profiles where user_id=l.actor) end) order by seq) from private.civic_log l where l.job=j.id and (private.is_admin() or not (l.changes?'participant'))),
 'files',(select jsonb_agg(jsonb_build_object('path',f.path,'kind',f.kind,'round',f.round_no) order by f.at) from private.civic_files f where f.job=j.id and (f.kind<>'Completion' or f.approved or private.is_admin() or j.staff=auth.uid())),
 'round',j.round_no,
 'people',(select jsonb_agg(jsonb_build_object('id',p.user_id,'name',private.civic_name(p.user_id),'present',a.present,'state',p.state) order by p.joined_at)
 from public.cleanup_participants p left join private.civic_attendance a on a.event=p.event_id and a.participant=p.user_id where p.event_id=j.event and (private.is_admin() or j.staff=auth.uid()))
 ) order by j.updated desc) from visible j),
 'notifications',(select jsonb_agg(jsonb_build_object('title',j.title,'message',l.verb,'at',l.at,'phase',l.phase) order by l.seq desc)
 from private.civic_inbox n join private.civic_log l on l.seq=n.entry join private.civic_cases j on j.id=l.job where n.recipient=auth.uid()),
 'events',(select jsonb_agg(jsonb_build_object('id',e.id,'organizer',coalesce(j.organizer,archive.details->>'organizer','City operations'),'instructions',coalesce(j.instructions,archive.details->>'instructions'),
 'phase',case when e.status='completed' then 'Completed' when e.status='cancelled' then 'Cancelled' else coalesce(j.phase,'Cleanup Scheduled') end,
 'cover',(select f.path from private.civic_files f where f.event=e.id and f.kind='Cover' order by f.at desc limit 1),
 'names',(select jsonb_agg(n.alias) from public.cleanup_participants p join private.civic_people n on n.person=p.user_id where n.consent and p.event_id=e.id and p.state='joined'),
 'present',(select present from private.civic_attendance where event=e.id and participant=auth.uid()),
 'history',(select jsonb_agg(jsonb_build_object('action',l.verb,'at',l.at) order by seq) from private.civic_log l where l.verb in ('Published','Rescheduled','Work started','Approved','Cancelled','Submit completion') and (l.changes->'case'->>'event'=e.id::text or l.changes->>'event'=e.id::text))
 )) from public.cleanup_events e left join private.civic_cases j on j.event=e.id
 left join lateral (select l.changes->'case' as details from private.civic_log l where j.id is null and l.changes->'case'->>'event'=e.id::text order by seq desc limit 1) archive on true)
)
$$;
create function public.civic_view() returns jsonb language sql stable security invoker set search_path='' as $$ select private.civic_view() $$;
create function public.civic_act(cmd text,payload jsonb) returns uuid language sql security invoker set search_path='' as $$ select private.civic_act(cmd,payload) $$;
revoke all on function private.civic_name(uuid),private.civic_record(private.civic_cases,text,text,jsonb,uuid),private.civic_report_sync(),private.civic_event_sync(),private.civic_registration(),private.civic_read(text),private.civic_view(),public.civic_view(),private.civic_act(text,jsonb),public.civic_act(text,jsonb) from public,anon,authenticated;
grant execute on function private.civic_read(text),private.civic_view(),public.civic_view() to anon,authenticated;
grant execute on function private.civic_act(text,jsonb),public.civic_act(text,jsonb) to authenticated;

$civic$;
 end if;
 if to_regclass('private.civic_cases') is null or to_regprocedure('public.civic_act(text,jsonb)') is null
 or to_regprocedure('public.civic_view()') is null or to_regprocedure('public.expired_evidence()') is null
 or to_regprocedure('public.submit_civic_report(uuid,text,text,text,double precision,double precision,text,uuid)') is null
 or not exists(select 1 from pg_trigger where tgname='evidence_slot' and tgrelid='public.report_evidence'::regclass)
 then raise exception 'Incomplete installation. Check migrations 017 and 020.'; end if;
 perform public.civic_view();
end $repair$;
notify pgrst, 'reload schema';
commit;
select has_function_privilege('anon','public.civic_view()','execute') as civic_read,
 has_function_privilege('authenticated','public.civic_act(text,jsonb)','execute') as civic_actions,
 exists(select 1 from storage.buckets where id='heatgrid-evidence' and public=false) as private_bucket;
