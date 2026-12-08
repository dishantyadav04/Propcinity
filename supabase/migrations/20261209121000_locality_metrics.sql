-- Phase 3: Locality Intelligence — indicators, Low/Base/High outlooks, risk flags, and stale-data review queue.
-- Additive and safe on a live database. Zero demographic, caste, religion, community, or commission fields.

create table if not exists public.locality_metrics (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities(id) on delete cascade,
  indicator_key text not null check (indicator_key in (
    'connectivity',
    'water_civic',
    'social_infra',
    'livability',
    'approvals_clarity',
    'price_momentum',
    'supply_balance'
  )),
  score int not null check (score between 0 and 100),
  value_label text not null default '',
  source text not null check (char_length(trim(source)) >= 2),
  updated_at timestamptz not null default now(),
  stale_after_days int not null default 90 check (stale_after_days between 7 and 365),
  unique (locality_id, indicator_key)
);

create index if not exists locality_metrics_locality_idx on public.locality_metrics (locality_id);
create index if not exists locality_metrics_updated_idx on public.locality_metrics (updated_at);

create table if not exists public.locality_outlooks (
  locality_id uuid primary key references public.localities(id) on delete cascade,
  low_pct numeric(5, 2) not null,
  base_pct numeric(5, 2) not null,
  high_pct numeric(5, 2) not null,
  horizon_years int not null default 5 check (horizon_years between 1 and 15),
  assumptions text not null check (char_length(trim(assumptions)) >= 5),
  source text not null check (char_length(trim(source)) >= 2),
  updated_at timestamptz not null default now(),
  check (low_pct <= base_pct and base_pct <= high_pct)
);

create table if not exists public.locality_risk_flags (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid not null references public.localities(id) on delete cascade,
  category text not null check (category in (
    'development_plan',
    'zoning',
    'reservation',
    'flood',
    'dispute'
  )),
  severity text not null check (severity in ('green', 'amber', 'red')),
  summary text not null check (char_length(trim(summary)) >= 3),
  source text not null check (char_length(trim(source)) >= 2),
  updated_at timestamptz not null default now()
);

create index if not exists locality_risk_flags_locality_idx on public.locality_risk_flags (locality_id, severity);

create table if not exists public.locality_stale_reports (
  id uuid primary key default gen_random_uuid(),
  locality_id uuid references public.localities(id) on delete set null,
  locality_name text not null,
  indicator_key text,
  reported_by_advisor_id uuid references public.advisors(id) on delete set null,
  note text not null check (char_length(trim(note)) between 3 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists locality_stale_reports_status_idx on public.locality_stale_reports (status, created_at desc);

alter table public.locality_metrics enable row level security;
alter table public.locality_outlooks enable row level security;
alter table public.locality_risk_flags enable row level security;
alter table public.locality_stale_reports enable row level security;

drop policy if exists locality_metrics_public_select on public.locality_metrics;
create policy locality_metrics_public_select on public.locality_metrics
  for select to anon, authenticated using (true);

drop policy if exists locality_outlooks_public_select on public.locality_outlooks;
create policy locality_outlooks_public_select on public.locality_outlooks
  for select to anon, authenticated using (true);

drop policy if exists locality_risk_flags_public_select on public.locality_risk_flags;
create policy locality_risk_flags_public_select on public.locality_risk_flags
  for select to anon, authenticated using (true);
