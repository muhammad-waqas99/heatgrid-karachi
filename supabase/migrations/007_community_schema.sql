begin;

create table public.waste_reports (
  id uuid primary key,
  reporter_id uuid not null references public.profiles(user_id),
  category text not null check (category in (
    'garbage_accumulation', 'illegal_dumping', 'blocked_drainage', 'public_space_cleanliness', 'water_station_hygiene'
  )),
  severity text not null check (severity in ('low', 'medium', 'high')),
  description text not null check (char_length(btrim(description)) between 1 and 500),
  lat double precision not null check (lat between 24.70 and 25.20),
  lng double precision not null check (lng between 66.85 and 67.35),
  public_lat double precision,
  public_lng double precision,
  status text not null default 'pending' check (status in ('pending', 'verified', 'scheduled', 'resolved', 'rejected')),
  station_id uuid references public.stations(id),
  version integer not null default 1 check (version > 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint waste_reports_public_pin_check check (
    (status in ('pending', 'rejected') and public_lat is null and public_lng is null)
    or (
      status in ('verified', 'scheduled', 'resolved')
      and public_lat is not null and public_lng is not null
      and public_lat = round(lat::numeric, 3)::double precision
      and public_lng = round(lng::numeric, 3)::double precision
    )
  )
);

create index waste_reports_status_created_idx on public.waste_reports (status, created_at desc);
create index waste_reports_reporter_created_idx on public.waste_reports (reporter_id, created_at desc);
create index waste_reports_station_id_idx on public.waste_reports (station_id) where station_id is not null;

create table public.cleanup_events (
  id uuid primary key,
  report_id uuid not null references public.waste_reports(id),
  organizer_id uuid not null references public.profiles(user_id),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  venue text not null check (char_length(btrim(venue)) between 1 and 200),
  lat double precision not null check (lat between 24.70 and 25.20),
  lng double precision not null check (lng between 66.85 and 67.35),
  starts_at timestamptz not null check (isfinite(starts_at)),
  ends_at timestamptz not null check (isfinite(ends_at) and ends_at > starts_at),
  capacity integer not null check (capacity > 0),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'completed')),
  summary text,
  version integer not null default 1 check (version > 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, report_id),
  constraint cleanup_events_summary_check check (
    (status = 'completed' and summary is not null and char_length(btrim(summary)) between 1 and 500)
    or (status <> 'completed' and summary is null)
  )
);

create unique index cleanup_events_scheduled_report_idx on public.cleanup_events (report_id) where status = 'scheduled';
create index cleanup_events_report_id_idx on public.cleanup_events (report_id);
create index cleanup_events_organizer_id_idx on public.cleanup_events (organizer_id);
create index cleanup_events_status_starts_idx on public.cleanup_events (status, starts_at);

create table public.cleanup_participants (
  event_id uuid not null references public.cleanup_events(id),
  user_id uuid not null references public.profiles(user_id),
  state text not null check (state in ('joined', 'withdrawn')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index cleanup_participants_user_id_idx on public.cleanup_participants (user_id);
create index cleanup_participants_joined_event_idx on public.cleanup_participants (event_id) where state = 'joined';

create table public.report_evidence (
  id uuid primary key,
  report_id uuid not null references public.waste_reports(id),
  event_id uuid,
  uploader_id uuid not null references public.profiles(user_id),
  kind text not null,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  foreign key (event_id, report_id) references public.cleanup_events(id, report_id),
  constraint report_evidence_kind_check check (
    (kind = 'before' and event_id is null) or (kind = 'after' and event_id is not null)
  ),
  constraint report_evidence_storage_path_check check (
    storage_path in (
      uploader_id::text || '/' || report_id::text || '/' || id::text || '.jpg',
      uploader_id::text || '/' || report_id::text || '/' || id::text || '.png',
      uploader_id::text || '/' || report_id::text || '/' || id::text || '.webp'
    )
  )
);

create unique index report_evidence_before_report_idx on public.report_evidence (report_id) where kind = 'before';
create unique index report_evidence_after_event_idx on public.report_evidence (event_id) where kind = 'after';
create index report_evidence_report_id_idx on public.report_evidence (report_id);
create index report_evidence_uploader_id_idx on public.report_evidence (uploader_id);

alter table public.waste_reports enable row level security;
alter table public.cleanup_events enable row level security;
alter table public.cleanup_participants enable row level security;
alter table public.report_evidence enable row level security;

revoke all on public.waste_reports, public.cleanup_events, public.cleanup_participants, public.report_evidence
from public, anon, authenticated;

commit;
