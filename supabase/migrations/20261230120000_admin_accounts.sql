-- Admin Portal: per-admin user accounts, role-based access control (RBAC),
-- scrypt password hashing, AES-256-GCM encrypted TOTP 2FA, single-use recovery codes,
-- and per-admin audit attribution.
--
-- Additive migration: safe to run on a live database without breaking legacy break-glass login.

-- 1. Individual admin accounts
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  email_normalized text generated always as (lower(trim(email))) stored,
  role text not null default 'editor'
    check (role in ('super_admin', 'editor', 'viewer')),
  password_hash text not null,
  totp_secret_encrypted text,
  totp_enabled boolean not null default false,
  totp_enabled_at timestamptz,
  is_active boolean not null default true,
  session_version integer not null default 1,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists admin_users_email_normalized_unique
  on public.admin_users (email_normalized)
  where email_normalized <> '';

-- Service-role only (no anon/authenticated policies)
alter table public.admin_users enable row level security;

-- 2. Single-use recovery codes for per-admin TOTP 2FA (stored hashed only)
create table if not exists public.admin_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.admin_users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_recovery_codes_unused_idx
  on public.admin_recovery_codes (admin_id)
  where used_at is null;

alter table public.admin_recovery_codes enable row level security;

-- 3. Attribute admin audit events to the authenticated admin_users row when available
alter table public.admin_audit_log
  add column if not exists admin_user_id uuid references public.admin_users(id) on delete set null;

create index if not exists admin_audit_log_admin_user_id_idx
  on public.admin_audit_log (admin_user_id, created_at desc)
  where admin_user_id is not null;

notify pgrst, 'reload schema';
