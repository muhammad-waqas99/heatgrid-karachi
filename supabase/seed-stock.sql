begin;

do $$
declare
  demo_actor uuid;
  moment timestamptz := transaction_timestamp();
begin
  select p.user_id into demo_actor
  from public.profiles p
  join public.stations s on s.id = p.station_id
  where p.role = 'operator' and s.is_demo and s.id = '10000000-0000-4000-8000-000000000001'
  order by p.user_id
  limit 1;

  if demo_actor is null then
    raise exception 'Seed the HeatGrid demo accounts and stations before adding simulated stock';
  end if;

  with inserted as (
    insert into public.inventory (station_id, item, qty, low_qty, next_supply_at, tracked_since, updated_at)
    select s.id, data.item, data.qty, data.low_qty, moment + interval '4 hours', moment - interval '3 hours', moment
    from public.stations s cross join (values ('water_l', 200, 40), ('ors_sachet', 40, 10)) data(item, qty, low_qty)
    where s.is_demo and left(s.id::text, 24) = '10000000-0000-4000-8000-'
    on conflict (station_id, item) do nothing
    returning station_id, item, qty, tracked_since
  )
  insert into public.movements (station_id, item, kind, delta, actor_id, at, action_id)
  select i.station_id, i.item, entry.kind, entry.delta, demo_actor, entry.at, gen_random_uuid()
  from inserted i
  cross join lateral (
    values
      ('opening', i.qty + case when i.item = 'water_l' then 140 else 4 end, i.tracked_since),
      ('usage', case when i.item = 'water_l' then -70 else -2 end, moment - interval '90 minutes'),
      ('usage', case when i.item = 'water_l' then -70 else -2 end, moment - interval '30 minutes')
  ) as entry(kind, delta, at);
end
$$;

commit;
