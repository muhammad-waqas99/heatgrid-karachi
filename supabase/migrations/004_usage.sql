begin;

alter table public.movements add constraint movements_kind_delta_check check (
  (kind = 'opening' and delta > 0 and restock_id is null)
  or (kind = 'usage' and delta < 0 and restock_id is null)
  or (kind = 'receipt' and delta > 0 and restock_id is not null)
);

create index movements_station_item_at_idx on public.movements (station_id, item, at desc);

commit;
