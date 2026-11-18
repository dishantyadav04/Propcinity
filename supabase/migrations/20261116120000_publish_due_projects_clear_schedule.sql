-- Clear the schedule once a project is published, so a later manual unpublish
-- is not undone by the cron (publish_at <= now() would match again).
--
-- Additive and safe on a live database.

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
     set is_published = true,
         publish_at = null
   where is_published = false
     and publish_at is not null
     and publish_at <= now();
  get diagnostics published = row_count;
  return published;
end;
$$;

revoke all on function publish_due_projects() from public, anon, authenticated;
grant execute on function publish_due_projects() to service_role;
