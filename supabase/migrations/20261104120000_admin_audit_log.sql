-- Append-only admin audit log. Every admin write records who did it (via the
-- "Acting as" advisor header), what changed and when. Service-role only.
--
-- Additive migration: safe to run on a live database.

create table if not exists admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references advisors(id) on delete set null,
  actor_name text not null default 'Admin',
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  meta jsonb not null default '{}'::jsonb
);

create index if not exists admin_audit_log_created_idx
  on admin_audit_log (created_at desc);
create index if not exists admin_audit_log_entity_idx
  on admin_audit_log (entity_type, created_at desc);
create index if not exists admin_audit_log_actor_idx
  on admin_audit_log (actor_id, created_at desc);

-- RLS with no policies means only the service-role client can read or write.
alter table admin_audit_log enable row level security;

-- Retention note (pending policy sign-off): purge rows older than 12 months,
-- e.g. `delete from admin_audit_log where created_at < now() - interval '12 months';`
-- Run monthly from a scheduled job once the retention window is confirmed.
