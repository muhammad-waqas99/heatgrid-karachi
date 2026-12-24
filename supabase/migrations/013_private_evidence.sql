begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('heatgrid-evidence', 'heatgrid-evidence', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function private.can_upload_evidence(object_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    join public.waste_reports r on r.id::text = split_part(object_name, '/', 2)
    where p.user_id = (select auth.uid())
      and p.user_id::text = split_part(object_name, '/', 1)
      and object_name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}\.(jpg|png|webp)$'
      and (
        (p.role = 'citizen' and r.reporter_id = p.user_id and r.status in ('pending', 'verified', 'scheduled')
          and not exists (select 1 from public.report_evidence e where e.report_id = r.id and e.kind = 'before'))
        or (p.role = 'admin' and exists (
          select 1 from public.cleanup_events e where e.report_id = r.id and e.status = 'completed'
            and not exists (select 1 from public.report_evidence m where m.event_id = e.id and m.kind = 'after')
        ))
      )
  )
$$;

create function private.can_read_evidence_object(object_name text)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.report_evidence e
      join public.waste_reports r on r.id = e.report_id
      join public.profiles p on p.user_id = (select auth.uid())
      where e.storage_path = object_name and (p.role = 'admin' or (p.role = 'citizen' and r.reporter_id = p.user_id))
    )
    or (
      split_part(object_name, '/', 1) = auth.uid()::text
      and not exists (select 1 from public.report_evidence e where e.storage_path = object_name)
    )
  )
$$;

create policy heatgrid_evidence_upload on storage.objects
for insert to authenticated with check (
  bucket_id = 'heatgrid-evidence' and private.can_upload_evidence(name)
);

create policy heatgrid_evidence_read on storage.objects
for select to authenticated using (
  bucket_id = 'heatgrid-evidence' and private.can_read_evidence_object(name)
);

create function private.can_discard_evidence_object(object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if split_part(object_name, '/', 1) is distinct from auth.uid()::text then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(object_name, 0));
  return not exists (select 1 from public.report_evidence e where e.storage_path = object_name);
end
$$;


create policy heatgrid_evidence_discard_orphan on storage.objects
for delete to authenticated using (
  bucket_id = 'heatgrid-evidence' and private.can_discard_evidence_object(name)
);


create function private.attach_evidence(
  evidence_id uuid, target_report uuid, evidence_kind text, object_path text, target_event uuid
)
returns public.report_evidence
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  report public.waste_reports;
  saved public.report_evidence;
  prefix text;
begin
  if actor is null then
    raise sqlstate 'PT401' using message = 'Sign in to attach evidence';
  end if;
  if evidence_id is null or target_report is null or evidence_kind is null
    or evidence_kind not in ('before', 'after') or object_path is null
    or (evidence_kind = 'before' and target_event is not null)
    or (evidence_kind = 'after' and target_event is null) then
    raise sqlstate 'PT400' using message = 'Choose a valid report, image and evidence type';
  end if;
  prefix := actor::text || '/' || target_report::text || '/' || evidence_id::text;
  if object_path not in (prefix || '.jpg', prefix || '.png', prefix || '.webp') then
    raise sqlstate 'PT400' using message = 'The evidence path does not match your upload';
  end if;

  perform private.require_community_role(case when evidence_kind = 'before' then 'citizen' else 'admin' end);
  select r.* into report from public.waste_reports r where r.id = target_report for update;
  if not found or (evidence_kind = 'before' and report.reporter_id <> actor) then
    raise insufficient_privilege using message = 'Evidence is unavailable for this report';
  end if;

  select e.* into saved from public.report_evidence e where e.id = evidence_id;
  if found then
    if saved.report_id = target_report and saved.uploader_id = actor and saved.kind = evidence_kind
      and saved.event_id is not distinct from target_event and saved.storage_path = object_path then return saved; end if;
    raise sqlstate 'PT409' using message = 'This evidence ID is already in use';
  end if;

  if evidence_kind = 'before' and report.status not in ('pending', 'verified', 'scheduled') then
    raise sqlstate 'PT409' using message = 'This report is closed for before evidence';
  end if;
  if evidence_kind = 'after' and not exists (
    select 1 from public.cleanup_events e where e.id = target_event and e.report_id = target_report and e.status = 'completed'
  ) then
    raise sqlstate 'PT409' using message = 'After evidence requires a completed cleanup linked to the report';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(object_path, 0));
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'heatgrid-evidence' and o.name = object_path
      and o.metadata ->> 'mimetype' in ('image/jpeg', 'image/png', 'image/webp')
      and (o.metadata ->> 'size')::bigint between 1 and 5242880
  ) then
    raise sqlstate 'PT400' using message = 'A valid private upload is required';
  end if;

  insert into public.report_evidence (id, report_id, event_id, uploader_id, kind, storage_path)
  values (evidence_id, target_report, target_event, actor, evidence_kind, object_path)
  on conflict do nothing returning * into saved;
  if not found then raise sqlstate 'PT409' using message = 'Evidence has already been attached'; end if;
  return saved;
end
$$;

create function public.attach_evidence(id uuid, report_id uuid, kind text, storage_path text, event_id uuid default null)
returns public.report_evidence
language sql
security invoker
set search_path = ''
as $$
  select * from private.attach_evidence($1, $2, $3, $4, $5)
$$;

revoke all on function private.can_upload_evidence(text), private.can_read_evidence_object(text), private.can_discard_evidence_object(text),
  private.attach_evidence(uuid, uuid, text, text, uuid), public.attach_evidence(uuid, uuid, text, text, uuid)
from public, anon, authenticated;
grant execute on function private.can_upload_evidence(text), private.can_read_evidence_object(text), private.can_discard_evidence_object(text),
  private.attach_evidence(uuid, uuid, text, text, uuid), public.attach_evidence(uuid, uuid, text, text, uuid)
to authenticated;

commit;
