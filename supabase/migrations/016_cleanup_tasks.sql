begin;

create table public.cleanup_tasks (
  id uuid primary key,
  event_id uuid not null references public.cleanup_events(id) on delete cascade,
  title text not null check (length(btrim(title)) between 3 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, title)
);

alter table public.cleanup_tasks enable row level security;
revoke all on public.cleanup_tasks from public, anon, authenticated;
grant select on public.cleanup_tasks to authenticated;

create policy cleanup_tasks_crew on public.cleanup_tasks for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.cleanup_participants p
    where p.event_id = cleanup_tasks.event_id and p.user_id = (select auth.uid()) and p.state = 'joined'
  )
);

create function private.manage_cleanup_task(task_id uuid, target_event uuid, action_name text, task_title text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  account_role text;
  event_status text;
  existing public.cleanup_tasks;
begin
  if action_name is null or action_name not in ('add', 'complete', 'reopen') or task_id is null or target_event is null then
    raise sqlstate 'PT400' using message = 'Select a cleanup and task action';
  end if;

  select p.role into account_role from public.profiles p where p.user_id = (select auth.uid());
  select e.status into event_status from public.cleanup_events e where e.id = target_event for update;
  if account_role is distinct from 'admin' and (account_role is distinct from 'citizen'
    or action_name <> 'complete' or not exists (
      select 1 from public.cleanup_participants p where p.event_id = target_event and p.user_id = (select auth.uid()) and p.state = 'joined'
    )) then
    raise insufficient_privilege using message = 'Only coordinators and joined volunteers can manage cleanup tasks';
  end if;

  select t.* into existing from public.cleanup_tasks t where t.id = task_id;
  if action_name = 'add' and found and existing.event_id = target_event and existing.title = btrim(task_title) then return; end if;
  if event_status is distinct from 'scheduled' then
    raise sqlstate 'PT409' using message = 'Tasks are closed for this cleanup';
  end if;

  if action_name = 'add' then
    if coalesce(length(btrim(task_title)),0) not between 3 and 100 then
      raise sqlstate 'PT400' using message = 'Enter a task title from 3 to 100 characters';
    end if;
    if (select count(*) from public.cleanup_tasks t where t.event_id = target_event) >= 30 then
      raise sqlstate 'PT409' using message = 'This cleanup already has 30 tasks';
    end if;
    insert into public.cleanup_tasks (id,event_id,title) values (task_id,target_event,btrim(task_title)) on conflict do nothing;
    if not found then raise sqlstate 'PT409' using message = 'This cleanup task already exists'; end if;
  else
    update public.cleanup_tasks t set completed_at = case when action_name = 'complete' then coalesce(t.completed_at, now()) else null end
    where t.id = task_id and t.event_id = target_event;
    if not found then raise sqlstate 'PT404' using message = 'Cleanup task not found'; end if;
  end if;
end
$$;

create function public.manage_cleanup_task(id uuid, event_id uuid, action text, title text default null)
returns void language sql security invoker set search_path = ''
as $$ select private.manage_cleanup_task($1,$2,$3,$4) $$;

revoke all on function private.manage_cleanup_task(uuid,uuid,text,text), public.manage_cleanup_task(uuid,uuid,text,text)
from public, anon, authenticated;
grant execute on function private.manage_cleanup_task(uuid,uuid,text,text), public.manage_cleanup_task(uuid,uuid,text,text)
to authenticated;

commit;
