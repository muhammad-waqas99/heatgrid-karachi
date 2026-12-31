-- Run after repair-civic.sql. Only demo data. No real-world checks or attendance.
begin;
select pg_advisory_xact_lock(hashtext('heatgrid.demo.refresh'));
do $demo$
declare
  host_id uuid;
  slot record;
  starts timestamptz;
  eid uuid;
  job private.civic_cases;
begin
  select e.organizer_id into host_id from public.cleanup_events e
    join public.profiles p on p.user_id=e.organizer_id and p.role='admin'
    where e.is_demo order by e.created_at limit 1;
  if host_id is null then raise exception 'No existing demo event with an admin organizer'; end if;

  for slot in select * from (values
    (2,'Saddar market cleanup','Empress Market Camp',18),
    (4,'Garden neighbourhood cleanup','Garden West Camp',12),
    (7,'Clifton walkway cleanup','Boat Basin Camp',20),
    (10,'Civil Lines litter pickup','Frere Hall Camp',16),
    (14,'PECHS park cleanup','Hill Park Pavilion',15),
    (21,'Jamshed Town cleanup','Mazar Gate Camp',24)
  ) as x(days_ahead,title,site,places)
  loop
    -- Keep an existing future edition, including registrations and rescheduling.
    if exists(select 1 from public.cleanup_events where is_demo and title='Demo - '||slot.title
      and (starts_at>now() or created_at::date=current_date)) then continue; end if;
    starts:=(((now() at time zone 'Asia/Karachi')::date + slot.days_ahead) + time '08:00') at time zone 'Asia/Karachi';
    insert into public.cleanup_events(id,organizer_id,title,venue,lat,lng,starts_at,ends_at,capacity,status,is_demo)
      select gen_random_uuid(),host_id,'Demo - '||slot.title,s.name||', '||s.area,s.lat,s.lng,starts,
        starts+interval '90 minutes',slot.places,'scheduled',true
      from public.stations s where s.is_demo and s.name=slot.site
      returning id into strict eid;
    insert into private.civic_cases(id,owner_id,kind,title,place,detail,lat,lng,suggested,phase,event,instructions,organizer)
      select gen_random_uuid(),host_id,'Event',e.title,e.venue,'Practice cleanup coordination in '||e.venue,
        e.lat,e.lng,starts,'Cleanup Scheduled',eid,
        'Simulation only. Practice joining and tracking attendance. No physical gathering is scheduled.',
        'HeatGrid demo team'
      from public.cleanup_events e where e.id=eid returning * into job;
    perform private.civic_record(job,'Published',null,jsonb_build_object('case',to_jsonb(job),'event',eid,'source','demo seed'));
  end loop;
end $demo$;

-- Refresh simulated checks only. Preserve closures and unavailable resources.
update public.stations s set checked_at=now(), source='seed', version=s.version+1,
  water=case when exists(select 1 from public.inventory i where i.station_id=s.id and item='water_l' and qty=0)
    then false else s.water end,
  ors=case when exists(select 1 from public.inventory i where i.station_id=s.id and item='ors_sachet' and qty=0)
    then false else s.ors end
where s.is_demo and s.status='open' and (s.checked_at is null or s.checked_at < now()-interval '5 minutes');
commit;
select title,starts_at at time zone 'Asia/Karachi' as start_pkt,capacity
from public.cleanup_events where is_demo and status='scheduled' and starts_at>now() order by starts_at;
select name,status,water,checked_at at time zone 'Asia/Karachi' as demo_check_pkt
from public.stations where is_demo order by name;
