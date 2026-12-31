begin;
insert into auth.users(id,raw_user_meta_data) values
('98000000-0000-4000-8000-000000000001','{"heatgrid_signup":"citizen","role":"admin","display_name":"Ayesha"}'),
('98000000-0000-4000-8000-000000000002','{"heatgrid_signup":"citizen","role":"operator"}'),
('98000000-0000-4000-8000-000000000003',null);
insert into public.profiles(user_id,role) values('98000000-0000-4000-8000-000000000003','admin');
do $$ begin
 if (select count(*) from public.profiles where role='citizen' and user_id::text like '98000000%')<>2
 or not exists(select 1 from public.citizen_settings where display_name='Ayesha') then raise exception 'unsafe signup';end if;
end $$;
create function pg_temp.citizen_test(i int)returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub','98000000-0000-4000-8000-00000000000'||i)::text,true)
$$;
set local role authenticated;
select pg_temp.citizen_test(1);
select public.submit_report('98000000-0000-4000-8000-000000000011','illegal_dumping','medium','Private context',24.86273,67.03221);
do $$
declare
 report_id uuid:='98000000-0000-4000-8000-000000000011';
 payload jsonb:=jsonb_build_object('id',gen_random_uuid(),'sourceReport',report_id,'revision',1,'title','Volunteer team',
 'place','Park gate','organizer','Community team','lat',24.863,'lng',67.032,'start',now()+interval '2 days',
 'end',now()+interval '2 days 1 hour','capacity',20,'instructions','Bring gloves','note','Help clean up the park');
 other jsonb:=payload||jsonb_build_object('id',gen_random_uuid(),'title','Other team');
 summary jsonb;
begin
 perform pg_temp.citizen_test(2);
 summary:=public.civic_view()->'directory'->0;
 if summary is null or summary->>'id' is not null or summary->>'lat' is not null or summary::text like '%Private context%' then raise exception 'private report leaked';end if;
 begin perform public.civic_act('Propose',payload);raise exception 'pending report accepted';exception when sqlstate 'PT409' then null;end;
 perform pg_temp.citizen_test(3);
 perform public.civic_act('Verify',jsonb_build_object('id',report_id,'revision',1));
 perform pg_temp.citizen_test(2);
 summary:=public.civic_view()->'directory'->0;
 if summary->>'id' is distinct from report_id::text or (summary->>'lat')::numeric<>24.863 or summary::text like '%Ayesha%' then raise exception 'directory projection';end if;
 perform public.civic_act('Propose',payload);
 perform public.civic_act('Propose',other);
 begin perform public.civic_act('Publish',payload);raise exception 'citizen published';exception when insufficient_privilege then null;end;
 perform pg_temp.citizen_test(3);
 perform public.civic_act('Publish',payload);
 begin perform public.civic_act('Publish',other);raise exception 'double booking';exception when sqlstate 'PT409' then null;end;
 if not exists(select 1 from public.cleanup_events e where e.report_id='98000000-0000-4000-8000-000000000011' and status='scheduled') then raise exception 'missing link';end if;
 perform public.civic_act('Cancel',jsonb_build_object('id',report_id,'revision',3,'note','Road unavailable'));
 perform pg_temp.citizen_test(2);
 if not exists(select 1 from jsonb_array_elements(public.civic_view()->'jobs') j where j->>'phase'='Cancelled') then raise exception 'proposal not closed';end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{}',true);
do $$ begin if public.civic_view()?'directory' then raise exception 'anonymous directory';end if;end $$;
rollback;
