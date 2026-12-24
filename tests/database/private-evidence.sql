begin;

insert into auth.users(id) values
  ('89000000-0000-4000-8000-000000000001'), ('89000000-0000-4000-8000-000000000002'),
  ('89000000-0000-4000-8000-000000000003');
insert into public.profiles (user_id,role) values
  ('89000000-0000-4000-8000-000000000001','citizen'),
  ('89000000-0000-4000-8000-000000000002','citizen'),
  ('89000000-0000-4000-8000-000000000003','admin');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"89000000-0000-4000-8000-000000000001"}', true);
select public.submit_report('89000000-0000-4000-8000-000000000010','illegal_dumping','medium','Waste by public road',24.861987,67.032123);
do $$
declare
  photo constant text := '89000000-0000-4000-8000-000000000001/89000000-0000-4000-8000-000000000010/89000000-0000-4000-8000-000000000020.jpg';
  target constant uuid := '89000000-0000-4000-8000-000000000010';
  evidence constant uuid := '89000000-0000-4000-8000-000000000020';
  saved public.report_evidence;
begin
  begin
    perform public.attach_evidence(evidence,target,'before',photo);
    raise exception 'Attachment accepted without object';
  exception when sqlstate 'PT400' then null;
  end;
  insert into storage.objects (bucket_id,name,metadata) values ('heatgrid-evidence',photo,'{"mimetype":"image/jpeg","size":120}');
  saved := public.attach_evidence(evidence,target,'before',photo);
  if saved is distinct from public.attach_evidence(evidence,target,'before',photo) then
    raise exception 'Evidence retry changed its record';
  end if;
  delete from storage.objects where name = photo;
  if found then raise exception 'Linked evidence was removed'; end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"89000000-0000-4000-8000-000000000002"}', true);
do $$
begin
  if exists (select 1 from public.report_evidence) or exists (select 1 from storage.objects) then
    raise exception 'Another citizen read private evidence';
  end if;
  begin
    insert into storage.objects (bucket_id,name,metadata) values (
      'heatgrid-evidence',
      '89000000-0000-4000-8000-000000000002/89000000-0000-4000-8000-000000000010/89000000-0000-4000-8000-000000000021.jpg',
      '{"mimetype":"image/jpeg","size":120}'
    );
    raise exception 'Another citizen uploaded evidence';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"89000000-0000-4000-8000-000000000003"}', true);
select public.review_report('89000000-0000-4000-8000-000000000010',1,'verify');
do $$
begin
  if (select count(*) from public.report_evidence) <> 1 or (select count(*) from storage.objects) <> 1 then
    raise exception 'Admin evidence visibility is wrong';
  end if;
  if public.get_city_layers(report_id => '89000000-0000-4000-8000-000000000010')::text
    like '%89000000-0000-4000-8000-000000000020%' then raise exception 'Public projection leaked evidence'; end if;
end
$$;
rollback;
