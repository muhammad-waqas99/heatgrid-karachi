begin;

insert into auth.users(id) values
  ('8a000000-0000-4000-8000-000000000001'), ('8a000000-0000-4000-8000-000000000002'),
  ('8a000000-0000-4000-8000-000000000003');
insert into public.profiles (user_id,role) values
  ('8a000000-0000-4000-8000-000000000001','citizen'),
  ('8a000000-0000-4000-8000-000000000002','citizen'),
  ('8a000000-0000-4000-8000-000000000003','admin');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"8a000000-0000-4000-8000-000000000001"}',true);
select public.submit_report('8a000000-0000-4000-8000-000000000010','illegal_dumping','medium','Waste by public road',24.861987,67.032123);
select set_config('request.jwt.claims','{"sub":"8a000000-0000-4000-8000-000000000003"}',true);
select public.review_report('8a000000-0000-4000-8000-000000000010',1,'verify');
select public.create_cleanup(
  '8a000000-0000-4000-8000-000000000020', '8a000000-0000-4000-8000-000000000010',2,
  'Test cleanup','Public road',24.862,67.032,now()+interval '1 day',now()+interval '26 hours',2
);
select public.manage_cleanup_task('8a000000-0000-4000-8000-000000000030','8a000000-0000-4000-8000-000000000020','add','Bring reusable sacks');
select public.manage_cleanup_task('8a000000-0000-4000-8000-000000000030','8a000000-0000-4000-8000-000000000020','add','Bring reusable sacks');

select set_config('request.jwt.claims','{"sub":"8a000000-0000-4000-8000-000000000002"}',true);
do $$
begin
  if exists (select 1 from public.cleanup_tasks) then raise exception 'Unjoined citizen could read task'; end if;
  begin
    perform public.manage_cleanup_task('8a000000-0000-4000-8000-000000000030','8a000000-0000-4000-8000-000000000020','complete');
    raise exception 'Unjoined citizen could complete task';
  exception when insufficient_privilege then null;
  end;
end
$$;
select public.set_participation('8a000000-0000-4000-8000-000000000020','join');
select public.manage_cleanup_task('8a000000-0000-4000-8000-000000000030','8a000000-0000-4000-8000-000000000020','complete');
do $$
begin
  if (select count(*) from public.cleanup_tasks where completed_at is not null) <> 1 then
    raise exception 'Completion or duplicate-safe creation failed';
  end if;
  begin
    perform public.manage_cleanup_task('8a000000-0000-4000-8000-000000000030','8a000000-0000-4000-8000-000000000020','reopen');
    raise exception 'Volunteer reopened a task';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claims','{"sub":"8a000000-0000-4000-8000-000000000003"}',true);
select public.manage_cleanup('8a000000-0000-4000-8000-000000000020',1,'cancel');
do $$
begin
  if not exists (select 1 from public.cleanup_tasks where completed_at is not null) then raise exception 'Cancel erased task history'; end if;
  begin
    perform public.manage_cleanup_task('8a000000-0000-4000-8000-000000000030','8a000000-0000-4000-8000-000000000020','reopen');
    raise exception 'Cancelled tasks could be modified';
  exception when sqlstate 'PT409' then null;
  end;
end
$$;
rollback;
