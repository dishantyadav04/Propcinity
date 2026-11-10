-- A4a — Scheduled project publishing
--
-- Admins can set publish_at on an unpublished project. A daily cron flips
-- is_published for anything whose time has arrived and clears publish_at so a
-- later manual unpublish is not undone. publish_due_projects() remains
-- available for manual runs; the cron updates directly so it can invalidate the
-- per-project page caches.
--
-- Also adds maintenance_per_sqft, which the cost-of-ownership panel already
-- reads (services/projects.ts -> mapProject). No parking charge on purpose:
-- the quoted unit price is inclusive of parking.
--
-- Additive and safe on a live database.

alter table projects
  add column if not exists publish_at timestamptz,
  add column if not exists maintenance_per_sqft numeric;

create index if not exists projects_publish_at_idx
  on projects (publish_at)
  where publish_at is not null and is_published = false;

create or replace function publish_due_projects()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  published integer := 0;
begin
  update projects
     set is_published = true
   where is_published = false
     and publish_at is not null
     and publish_at <= now();
  get diagnostics published = row_count;
  return published;
end;
$$;

revoke all on function publish_due_projects() from public, anon, authenticated;
grant execute on function publish_due_projects() to service_role;
