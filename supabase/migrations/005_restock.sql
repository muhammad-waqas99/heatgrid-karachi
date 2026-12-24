begin;

alter table public.restocks add constraint restocks_state_metadata_check check (
  (state = 'pending' and decided_by is null and decided_at is null and received_by is null and received_at is null)
  or (state in ('approved', 'rejected') and decided_by is not null and decided_at is not null and received_by is null and received_at is null)
  or (state = 'received' and decided_by is not null and decided_at is not null and received_by is not null and received_at is not null)
);

create unique index restocks_open_item_idx on public.restocks (station_id, item) where state in ('pending', 'approved');
create index restocks_state_created_idx on public.restocks (state, created_at desc);

commit;
