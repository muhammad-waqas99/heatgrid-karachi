begin;
-- Only the trusted decoder writes files. Attachment, read and immediate
-- cleanup still use the caller's identity and 013's transaction locks.
drop policy heatgrid_evidence_upload on storage.objects;
drop index public.report_evidence_before_report_idx;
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
commit;
