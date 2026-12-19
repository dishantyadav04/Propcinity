-- MahaRERA statutory dossiers and weekly snapshot history.
-- Public read-only access on rera_dossiers; snapshots and all writes are service-role only.

create table if not exists rera_dossiers (
  rera_id                   text primary key,
  maharera_view_id          bigint,
  project_name              text,
  status                    text,
  registration_date         text,
  original_completion_date  text,
  revised_completion_date   text,
  total_units               integer,
  sold_units                integer,
  complaints_count          integer not null default 0,
  litigations_count         integer not null default 0,
  construction_pct          numeric(5,2),
  tracking_tier             text not null default 'weekly'
                            check (tracking_tier in ('daily', 'weekly', 'indexed')),
  source_label              text,
  official_url              text,
  dossier                   jsonb not null,
  changelog                 jsonb not null default '[]'::jsonb,
  snapshot_count            integer not null default 1,
  captured_at               timestamptz not null,
  updated_at                timestamptz not null default now()
);

create index if not exists rera_dossiers_captured_at_idx
  on rera_dossiers (captured_at desc);

create index if not exists rera_dossiers_status_idx
  on rera_dossiers (status);

create table if not exists rera_dossier_snapshots (
  id            uuid primary key default gen_random_uuid(),
  rera_id       text not null references rera_dossiers(rera_id) on delete cascade,
  captured_at   timestamptz not null,
  source        text not null default 'manual-capture'
                check (source in ('manual-capture', 'vendor-feed', 'admin-upload')),
  dossier       jsonb not null,
  raw_envelope  jsonb,
  created_at    timestamptz not null default now(),
  unique (rera_id, captured_at)
);

create index if not exists rera_dossier_snapshots_rera_captured_idx
  on rera_dossier_snapshots (rera_id, captured_at desc);

alter table rera_dossiers enable row level security;
alter table rera_dossier_snapshots enable row level security;

create policy "Public read RERA dossiers"
  on rera_dossiers for select using (true);

-- No public policy on rera_dossier_snapshots and no insert/update/delete policies:
-- only the service role (admin API / weekly sync) can write dossiers or read raw snapshots.
