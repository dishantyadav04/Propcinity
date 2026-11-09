-- Lead CRM: advisors (named people, not login accounts), assignment, contact
-- tracking, follow-ups, SLA dates and an append-only activity timeline.
--
-- The leads table predates this migration, so every change is additive. Never
-- recreate or rename an existing column here.

create table if not exists advisors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table leads
  add column if not exists assigned_to uuid references advisors(id) on delete set null,
  add column if not exists assigned_at timestamptz,
  add column if not exists first_contacted_at timestamptz,
  add column if not exists last_contacted_at timestamptz,
  add column if not exists next_follow_up_at timestamptz,
  add column if not exists status_changed_at timestamptz,
  add column if not exists lost_reason text,
  add column if not exists site_visit_at timestamptz,
  add column if not exists phone_normalized text
    generated always as (right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10)) stored;

create index if not exists leads_phone_normalized_idx on leads (phone_normalized);
create index if not exists leads_assigned_to_idx on leads (assigned_to);
create index if not exists leads_next_follow_up_idx on leads (next_follow_up_at)
  where next_follow_up_at is not null;
create index if not exists leads_status_created_idx on leads (status, created_at desc);
create index if not exists leads_intent_idx on leads (intent_label, intent_score desc);

create table if not exists lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  type text not null check (type in
    ('note','call','whatsapp','email','status_change','assignment','follow_up','site_visit','system')),
  outcome text check (outcome in
    ('connected','no_answer','busy','wrong_number','callback_requested','not_interested')),
  body text,
  meta jsonb not null default '{}'::jsonb,
  actor_id uuid references advisors(id) on delete set null,
  actor_name text,
  created_at timestamptz not null default now()
);

create index if not exists lead_activities_lead_idx on lead_activities (lead_id, created_at desc);

-- Service-role only (admin client). No policies = no public access.
alter table advisors enable row level security;
alter table lead_activities enable row level security;

-- Backfill old leads so the SLA report does not flag historical records as
-- breached the moment this ships.
update leads
set first_contacted_at = coalesce(first_contacted_at, created_at),
    status_changed_at = coalesce(status_changed_at, created_at)
where status <> 'new';
