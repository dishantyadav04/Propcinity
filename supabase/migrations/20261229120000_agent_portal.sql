-- Agent Portal: per-agent login credentials, AES-256-GCM encrypted TOTP 2FA,
-- single-use recovery codes, role scoping (loan / property), loan application
-- assignment + actor audit trail, and explicit lead vertical classification.
--
-- Additive migration: safe to run on a live database.

-- 1. Upgrade advisors into role-scoped agent portal accounts
alter table advisors
  add column if not exists email_normalized text
    generated always as (lower(trim(coalesce(email, '')))) stored,
  add column if not exists can_access_loan boolean not null default false,
  add column if not exists can_access_property boolean not null default true,
  add column if not exists visibility_scope text not null default 'assigned_only'
    check (visibility_scope in ('assigned_only', 'team_pool')),
  add column if not exists password_hash text,
  add column if not exists totp_secret_encrypted text,
  add column if not exists totp_enabled boolean not null default false,
  add column if not exists totp_enabled_at timestamptz,
  add column if not exists portal_status text not null default 'uninvited'
    check (portal_status in ('uninvited', 'invited', 'active', 'locked')),
  add column if not exists invite_token_hash text,
  add column if not exists invite_expires_at timestamptz,
  add column if not exists last_login_at timestamptz,
  add column if not exists session_version integer not null default 1;

create unique index if not exists advisors_email_normalized_unique
  on advisors (email_normalized)
  where email_normalized <> '';

create index if not exists advisors_invite_token_hash_idx
  on advisors (invite_token_hash)
  where invite_token_hash is not null;

-- 2. Single-use recovery codes for agent TOTP 2FA (stored hashed only)
create table if not exists advisor_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references advisors(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists advisor_recovery_codes_unused_idx
  on advisor_recovery_codes (advisor_id)
  where used_at is null;

-- Service-role only (no public policies)
alter table advisor_recovery_codes enable row level security;

-- 3. Loan application assignment, follow-ups, lead link, and actor attribution
alter table loan_applications
  add column if not exists assigned_to uuid references advisors(id) on delete set null,
  add column if not exists assigned_at timestamptz,
  add column if not exists next_follow_up_at timestamptz,
  add column if not exists last_contacted_at timestamptz,
  add column if not exists lead_id uuid references leads(id) on delete set null;

create index if not exists loan_applications_assigned_status_idx
  on loan_applications (assigned_to, status, created_at desc);

create index if not exists loan_applications_assigned_followup_idx
  on loan_applications (assigned_to, next_follow_up_at)
  where next_follow_up_at is not null;

alter table loan_application_events
  add column if not exists actor_id uuid references advisors(id) on delete set null,
  add column if not exists actor_name text;

-- 4. Explicit lead vertical classification ('property' vs 'loan')
alter table leads
  add column if not exists lead_vertical text not null default 'property'
    check (lead_vertical in ('property', 'loan'));

-- Backfill existing loan callback leads
update leads
set lead_vertical = 'loan'
where lead_vertical = 'property'
  and (
    trigger_source like 'loans_advisor%'
    or bank_product_id is not null
    or requested_loan_amount is not null
  );

create index if not exists leads_vertical_assigned_status_idx
  on leads (lead_vertical, assigned_to, status, created_at desc);

notify pgrst, 'reload schema';
