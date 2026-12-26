begin;

insert into auth.users(id) values
  ('88000000-0000-4000-8000-000000000001'), ('88000000-0000-4000-8000-000000000002'),
  ('88000000-0000-4000-8000-000000000003'), ('88000000-0000-4000-8000-000000000004');
insert into public.stations (id,name,kind,area,address,hours,lat,lng) values
  ('88000000-0000-4000-8000-000000000010','First site','camp','Saddar','Public street','08:00',24.868,67.031),
  ('88000000-0000-4000-8000-000000000011','Second site','camp','Clifton','Public street','09:00',24.834,67.032);
insert into public.profiles (user_id,role,station_id) values
  ('88000000-0000-4000-8000-000000000001','citizen',null),
  ('88000000-0000-4000-8000-000000000002','citizen',null),
  ('88000000-0000-4000-8000-000000000003','admin',null),
  ('88000000-0000-4000-8000-000000000004','operator','88000000-0000-4000-8000-000000000010');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"88000000-0000-4000-8000-000000000001"}', true);
insert into public.citizen_settings (display_name,water_break_minutes) values ('Test Citizen',30);
select public.submit_report('88000000-0000-4000-8000-000000000020','illegal_dumping','medium','Waste by public road',24.861234,67.032341);
select public.submit_relief_request('88000000-0000-4000-8000-000000000030','cooling_shelter',24.861234,67.032341,'Shelter needed near the market');
select public.submit_relief_request('88000000-0000-4000-8000-000000000030','cooling_shelter',24.861234,67.032341,'Shelter needed near the market');
do $$
begin
  if (select count(*) from public.relief_requests) <> 1
    or (select count(*) from public.report_status_history where status = 'pending') <> 1 then
    raise exception 'Citizen writes or repeat submission failed';
  end if;
  begin
    perform public.save_station_details('88000000-0000-4000-8000-000000000011',1,'New title','camp','Clifton','Public street','10:00',24.834,67.032);
    raise exception 'Citizen edited a station';
  exception when insufficient_privilege then null;
  end;
  update public.relief_requests set state = 'closed';
  if found then raise exception 'Citizen closed a request'; end if;
  begin
    perform public.save_station_occupancy('88000000-0000-4000-8000-000000000010',12,0);
    raise exception 'Citizen updated operations';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.assign_operator('88000000-0000-4000-8000-000000000004','88000000-0000-4000-8000-000000000011');
    raise exception 'Citizen assigned operator';
  exception when insufficient_privilege then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"88000000-0000-4000-8000-000000000002"}', true);
do $$
begin
  if exists (select 1 from public.relief_requests) or exists (select 1 from public.report_status_history)
    or exists (select 1 from public.citizen_settings) then raise exception 'Private citizen data leaked'; end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"88000000-0000-4000-8000-000000000004"}', true);
select public.save_station_occupancy('88000000-0000-4000-8000-000000000010',12,7);
select public.save_station_details('88000000-0000-4000-8000-000000000010',1,'Edited name',null,null,null,'08:30',null,null);
do $$
begin
  if (select hours from public.stations where id = '88000000-0000-4000-8000-000000000010') <> '08:30'
    or (select name from public.stations where id = '88000000-0000-4000-8000-000000000010') <> 'First site' then
    raise exception 'Operator modified fields beyond operating hours';
  end if;
  begin
    perform public.save_station_occupancy('88000000-0000-4000-8000-000000000010',12,13);
    raise exception 'Invalid occupancy passed';
  exception when sqlstate 'PT400' then null;
  end;
  begin
    perform public.save_station_details('88000000-0000-4000-8000-000000000010',1,null,null,null,null,'09:30',null,null);
    raise exception 'Stale version passed';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.save_station_occupancy('88000000-0000-4000-8000-000000000011',12,7);
    raise exception 'Unassigned operator updated occupancy';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_station_details('88000000-0000-4000-8000-000000000099',null,'New site','camp','Saddar','New road','08:30',24.86,67.03);
    raise exception 'Operator created a station';
  exception when insufficient_privilege then null;
  end;
  perform public.confirm_station('88000000-0000-4000-8000-000000000011',1,'open',true,false,true,false,false);
  perform public.save_station_details('88000000-0000-4000-8000-000000000011',2,'Moved site','camp','Clifton','New road','10:30',24.835,67.032);
  if not exists (select 1 from public.stations where id='88000000-0000-4000-8000-000000000011'
    and version=3 and hours='10:30' and name='Moved site' and checked_at is null) then
    raise exception 'Cross-station details or location invalidation failed';
  end if;
  begin
    perform public.save_station_details('88000000-0000-4000-8000-000000000011',3,'Bad location','camp','Clifton','New road','10:30',0,0);
    raise exception 'Operator saved invalid coordinates';
  exception when sqlstate 'PT400' then null;
  end;
end
$$;

select set_config('request.jwt.claims', '{"sub":"88000000-0000-4000-8000-000000000003"}', true);
select public.review_report('88000000-0000-4000-8000-000000000020',1,'verify');
update public.relief_requests set state = 'reviewed' where id = '88000000-0000-4000-8000-000000000030';
insert into public.relief_partners (id,name,category,station_id) values
  ('88000000-0000-4000-8000-000000000050','Community test group','community','88000000-0000-4000-8000-000000000011');
select public.assign_operator('88000000-0000-4000-8000-000000000004','88000000-0000-4000-8000-000000000011');
select public.save_station_details('88000000-0000-4000-8000-000000000012',null,'New site','Camp','Saddar','Public street','08:00',24.869,67.031);
select public.configure_inventory('88000000-0000-4000-8000-000000000012','ors_sachet',100,25,now()+interval '1 day');
select public.configure_inventory('88000000-0000-4000-8000-000000000012','ors_sachet',999,30,null);
do $$
begin
  if not exists (select 1 from public.inventory where station_id = '88000000-0000-4000-8000-000000000012'
    and item = 'ors_sachet' and qty = 100 and low_qty = 30 and next_supply_at is null) then
    raise exception 'Configuring an existing inventory item changed its balance';
  end if;
end
$$;
do $$
begin
  if (select array_agg(status order by version) from public.report_status_history where report_id = '88000000-0000-4000-8000-000000000020')
    is distinct from array['pending','verified']
    or (select state from public.relief_requests where id = '88000000-0000-4000-8000-000000000030') <> 'reviewed'
    or not exists (select 1 from public.relief_partners where id = '88000000-0000-4000-8000-000000000050') then
    raise exception 'Admin changes or status transition history failed';
  end if;
end
$$;

select set_config('request.jwt.claims', '{"sub":"88000000-0000-4000-8000-000000000004"}', true);
do $$
begin
  if exists (select 1 from public.relief_partners) or exists (select 1 from public.station_operations) then
    raise exception 'Operator retained data from former assignment or could read partner directory';
  end if;
end
$$;
rollback;
