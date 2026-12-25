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
  begin
    insert into storage.objects (bucket_id,name,metadata) values ('heatgrid-evidence',photo,'{"mimetype":"image/jpeg","size":120}');
    raise exception 'Direct browser upload bypassed decoder';
  exception when insufficient_privilege then null;
  end;
  reset role;
  insert into storage.objects (bucket_id,name,metadata) values ('heatgrid-evidence',photo,'{"mimetype":"image/jpeg","size":120}');
  set local role authenticated;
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
reset role;
insert into storage.objects (bucket_id,name,metadata,created_at)
select 'heatgrid-evidence','89000000-0000-4000-8000-000000000001/89000000-0000-4000-8000-000000000010/89000000-0000-4000-8000-0000000000'||n||'.jpg',
'{"mimetype":"image/jpeg","size":120}',case when n=24 then now()-interval '2 hours' else now() end from generate_series(21,24) n;
do $$ begin
 if (select count(*) from public.expired_evidence())<>1 then raise exception 'Wrong orphan selection';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"89000000-0000-4000-8000-000000000001"}', true);
do $$ declare n int; obj text; begin
 for n in 21..24 loop
 obj:='89000000-0000-4000-8000-0000000000'||n;
 begin
 perform public.attach_evidence(obj::uuid,'89000000-0000-4000-8000-000000000010','before','89000000-0000-4000-8000-000000000001/89000000-0000-4000-8000-000000000010/'||obj||'.jpg');
 if n>22 then raise exception 'Site photo limit exceeded';end if;
 exception when sqlstate 'PT409' then if n<=22 then raise;end if;
 end;
 end loop;
 if has_function_privilege(current_user,'public.expired_evidence()','EXECUTE') then raise exception 'Orphan list exposed';end if;
end $$;
rollback;
