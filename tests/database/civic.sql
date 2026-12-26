begin;
insert into auth.users(id) select ('97000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,5)i;
insert into public.stations(id,name,area,address,kind,hours,lat,lng)values('97000000-0000-4000-8000-000000000010','Water','Saddar','Market','camp','Day',24.86,67.03);
insert into public.profiles(user_id,role,station_id)select id,case right(id::text,1) when '3' then 'admin' when '4' then 'operator' else 'citizen' end,
 case when right(id::text,1)='4' then '97000000-0000-4000-8000-000000000010'::uuid end from auth.users where id::text like '97000000%';
create function pg_temp.who(i int)returns void language sql as $$ select set_config('request.jwt.claims',jsonb_build_object('sub','97000000-0000-4000-8000-00000000000'||i)::text,true) $$;
create function pg_temp.act(i int,cmd text,n int,rev int,extra jsonb default '{}')returns uuid language plpgsql as $$
begin perform pg_temp.who(i); return public.civic_act(cmd,jsonb_build_object('id','97000000-0000-4000-8000-0000000000'||n,'revision',rev,'note','The public road needs attention')||extra);end $$;
set local role authenticated;
select pg_temp.who(1);
select public.submit_civic_report('97000000-0000-4000-8000-000000000020','illegal_dumping','medium','Waste by road',24.86,67.03,'Market gate');
do $$ begin
 if public.civic_view()->'jobs'->0->>'place' is distinct from 'Market gate' then raise exception 'missing landmark';end if;
 begin perform public.submit_report('97000000-0000-4000-8000-000000000029','illegal_dumping','medium','Waste by road',24.86,67.03);raise exception 'duplicate accepted';exception when sqlstate 'PT409' then null;end;
end $$;
select public.submit_report('97000000-0000-4000-8000-000000000021','blocked_drainage','high','Drain blocked',24.862,67.031);
select pg_temp.act(1,'Profile',20,1,'{"title":"Ali","consent":true}');
select pg_temp.act(3,'Request information',20,1);
select pg_temp.act(1,'Respond',20,2);
select pg_temp.act(3,'Verify',20,3);
select pg_temp.act(3,'Duplicate',21,1,'{"person":"97000000-0000-4000-8000-000000000020"}');
select pg_temp.act(1,'Resubmit',21,2);
select pg_temp.act(3,'Verify',21,3);
select pg_temp.act(3,'Assign',21,4,'{"person":"97000000-0000-4000-8000-000000000004"}');
select pg_temp.act(4,'Start',21,5);
do $$ begin
 begin perform pg_temp.act(2,'Approve',21,6);raise exception 'citizen approved';exception when insufficient_privilege then null;end;
 begin perform pg_temp.act(4,'Submit completion',21,6);raise exception 'missing evidence';exception when sqlstate 'PT400' then null;end;
 perform pg_temp.who(2);
 if public.civic_view()->>'jobs' is not null then raise exception 'unrelated citizen saw tasks';end if;
end $$;
select pg_temp.act(3,'Publish',20,4,jsonb_build_object('title','Saddar cleanup','organizer','Team','place','Market','lat',24.86,'lng',67.03,'start',now()+interval '1 day','end',now()+interval '2 days','instructions','Meet at entrance','capacity',2));
select pg_temp.act(3,'Assign',20,5,'{"person":"97000000-0000-4000-8000-000000000004"}');
select set_config('test.event',(select id::text from public.cleanup_events where report_id='97000000-0000-4000-8000-000000000020'),true);
select pg_temp.who(1);
select public.set_participation(current_setting('test.event')::uuid,'join');
select public.set_participation(current_setting('test.event')::uuid,'join');
select pg_temp.who(2);
select public.set_participation(current_setting('test.event')::uuid,'join');
do $$ begin
 perform pg_temp.who(5);
 begin perform public.set_participation(current_setting('test.event')::uuid,'join'); raise exception 'over capacity';exception when sqlstate 'PT409' then null;end;
end $$;
reset role;
update public.cleanup_events set starts_at=now()-interval '1 hour' where id=current_setting('test.event')::uuid;
set local role authenticated;
select pg_temp.act(4,'Attendance',20,6,'{"person":"97000000-0000-4000-8000-000000000001","present":true}');
select pg_temp.act(4,'Attendance',20,6,'{"person":"97000000-0000-4000-8000-000000000002","present":false}');
select pg_temp.act(4,'Start',20,6);
reset role;
insert into storage.objects(bucket_id,name,metadata,user_metadata)
select 'heatgrid-evidence','civic/97000000-0000-4000-8000-0000000000'||n||'.jpg','{"mimetype":"image/jpeg","size":800}',
 jsonb_build_object('actor','97000000-0000-4000-8000-000000000004','kind','Completion','job','97000000-0000-4000-8000-0000000000'||n,'revision',case when n=20 then 7 else 6 end)
 from generate_series(20,21)n;
set local role authenticated;
select pg_temp.act(4,'Attach',20,7,'{"photo":"Completion","path":"civic/97000000-0000-4000-8000-000000000020.jpg"}');
select pg_temp.act(4,'Submit completion',20,7);
do $$ begin
 perform pg_temp.who(1);
 if exists(select 1 from storage.objects where name like 'civic/%') or public.civic_view()::text like '%civic/97000000%' then raise exception 'unapproved evidence exposed';end if;
 begin perform pg_temp.act(4,'Approve',20,8);raise exception 'worker approved';exception when insufficient_privilege then null;end;
 perform pg_temp.who(3);
 if (select status from public.waste_reports where id='97000000-0000-4000-8000-000000000020')<>'scheduled' then raise exception 'premature resolution';end if;
end $$;
select pg_temp.act(3,'Approve',20,8);
do $$ begin
 if (select status from public.cleanup_events where id=current_setting('test.event')::uuid)<>'completed' then raise exception 'event open';end if;
 perform pg_temp.who(1);
 if not exists(select 1 from storage.objects where name like 'civic/%') then raise exception 'approved photo missing';end if;
 if not exists(select 1 from public.waste_reports where status='resolved') or jsonb_array_length(public.civic_view()->'notifications')<5 then raise exception 'resolution or notifications missing';end if;
 perform pg_temp.who(2);
 if exists(select 1 from storage.objects where name like 'civic/%') then raise exception 'evidence exposed';end if;
end $$;
select pg_temp.act(1,'Reopen',20,9);
select pg_temp.act(4,'Attach',21,6,'{"photo":"Completion","path":"civic/97000000-0000-4000-8000-000000000021.jpg"}');
select pg_temp.act(4,'Submit completion',21,6);
select pg_temp.act(3,'Return',21,7);
do $$ declare data jsonb:=jsonb_build_object('title','Park volunteers','place','Park gate','organizer','Friends','lat',24.88,'lng',67.04,'start',now()+interval '4 days','end',now()+interval '5 days','instructions','Bring gloves','capacity',12);begin
 begin perform pg_temp.act(4,'Submit completion',21,8);raise exception 'recycled photo';exception when sqlstate 'PT400' then null;end;
 perform pg_temp.act(1,'Propose',24,1,data||'{"title":"Drain watch"}');
 begin perform pg_temp.act(3,'Reject',24,1,'{"note":"no"}');raise exception 'short rejection';exception when sqlstate 'PT400' then null;end;
 perform pg_temp.act(3,'Reject',24,1);
 perform pg_temp.act(1,'Resubmit',24,2);
 begin perform pg_temp.act(3,'Publish',24,2,data);raise exception 'stale update';exception when sqlstate 'PT409' then null;end;
 perform pg_temp.act(1,'Propose',22,1,data);
 perform pg_temp.act(3,'Publish',22,1,data);
 perform pg_temp.act(3,'Reschedule',22,2,data||jsonb_build_object('start',now()+interval '3 days'));
 perform pg_temp.act(3,'Cancel',22,3);
 perform pg_temp.act(3,'Create',23,1,data);
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{}',true);
do $$ declare data jsonb:=public.civic_view();begin
 if data->>'jobs' is not null or not(data::text like '%Ali%') or data::text like '%97000000-0000-4000-8000-000000000001%' then raise exception 'public privacy failed';end if;
end $$;
rollback;