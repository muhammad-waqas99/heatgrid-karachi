do $$
begin
  if (select count(*) from public.stations where is_demo) <> 12
    or (select count(*) from public.zones) <> 24
    or (select count(*) from public.waste_reports where is_demo) <> 6
    or (select count(*) from public.cleanup_events where is_demo) <> 2
    or (select count(*) from public.profiles) <> 3 then
    raise exception 'Demo records are missing or duplicated';
  end if;
end
$$;

set role anon;

do $$
declare
  layers jsonb := public.get_city_layers();
  report jsonb;
  event jsonb;
begin
  if jsonb_array_length(layers -> 'reports') <> 3 or jsonb_array_length(layers -> 'cleanups') <> 1 then
    raise exception 'The default layers do not show only active public records';
  end if;

  for report in select jsonb_array_elements(layers -> 'reports') loop
    if report ?| array['reporterId', 'reporter_id', 'description', 'publicLat', 'evidence', 'version']
      or (report ->> 'lat')::numeric <> round((report ->> 'lat')::numeric, 3)
      or (report ->> 'lng')::numeric <> round((report ->> 'lng')::numeric, 3) then
      raise exception 'An unsanitized report reached the public map';
    end if;
  end loop;

  event := layers #> '{cleanups,0}';
  if event ?| array['organizerId', 'organizer_id', 'roster', 'participants', 'userId']
    or (event ->> 'joinedCount')::integer <> 1 then
    raise exception 'The public event projection is incorrect';
  end if;

  if jsonb_array_length(public.get_city_layers(report_statuses => array['pending', 'rejected']) -> 'reports') <> 0
    or jsonb_array_length(public.get_city_layers(report_statuses => array['resolved']) -> 'reports') <> 1
    or jsonb_array_length(public.get_city_layers(cleanup_statuses => array['completed']) -> 'cleanups') <> 1
    or jsonb_array_length(public.get_city_layers(report_id => '10000000-0000-4000-8000-000000000106') -> 'reports') <> 1 then
    raise exception 'Explicit filters bypassed privacy or missed approved records';
  end if;
end
$$;

reset role;
