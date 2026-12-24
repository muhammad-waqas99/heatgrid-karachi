begin;

create table public.stations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null,
  area text not null,
  address text not null,
  hours text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  status text not null default 'unconfirmed' check (status in ('open', 'closed', 'temporary', 'unconfirmed')),
  water boolean,
  ors boolean,
  shade boolean,
  cooling boolean,
  aid boolean,
  source text not null default 'seed' check (source in ('seed', 'operator')),
  checked_at timestamptz,
  version integer not null default 1 check (version > 0),
  is_demo boolean not null default false
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null,
  station_id uuid references public.stations(id),
  constraint profiles_role_check check (role in ('operator', 'admin')),
  constraint profiles_station_assignment_check check ((role = 'operator') = (station_id is not null))
);

create index profiles_station_id_idx on public.profiles (station_id) where station_id is not null;

create table public.inventory (
  station_id uuid not null references public.stations(id),
  item text not null check (item in ('water_l', 'ors_sachet')),
  qty integer not null check (qty >= 0),
  low_qty integer not null check (low_qty >= 0),
  next_supply_at timestamptz,
  tracked_since timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (station_id, item)
);

create table public.restocks (
  id uuid primary key,
  station_id uuid not null,
  item text not null,
  amount integer not null check (amount > 0),
  state text not null default 'pending' check (state in ('pending', 'approved', 'rejected', 'received')),
  requested_by uuid not null references auth.users(id),
  decided_by uuid references auth.users(id),
  received_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  received_at timestamptz,
  foreign key (station_id, item) references public.inventory(station_id, item)
);

create table public.movements (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null,
  item text not null,
  kind text not null,
  delta integer not null,
  actor_id uuid not null references auth.users(id),
  at timestamptz not null default now(),
  restock_id uuid unique references public.restocks(id),
  action_id uuid not null unique,
  foreign key (station_id, item) references public.inventory(station_id, item)
);

create table public.zones (
  id text primary key,
  center_lat double precision not null check (center_lat between -90 and 90),
  center_lng double precision not null check (center_lng between -180 and 180),
  pop smallint not null check (pop between 0 and 100),
  activity smallint not null check (activity between 0 and 100),
  demand smallint not null check (demand between 0 and 100),
  site_name text,
  site_lat double precision check (site_lat between -90 and 90),
  site_lng double precision check (site_lng between -180 and 180),
  eligible boolean not null default false,
  constraint zones_site_check check (not eligible or (site_name is not null and site_lat is not null and site_lng is not null))
);

alter table public.stations enable row level security;
alter table public.profiles enable row level security;
alter table public.inventory enable row level security;
alter table public.restocks enable row level security;
alter table public.movements enable row level security;
alter table public.zones enable row level security;

revoke all on public.stations, public.profiles, public.inventory, public.restocks, public.movements, public.zones
from public, anon, authenticated;

commit;
