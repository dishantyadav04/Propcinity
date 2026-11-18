-- Publish scheduled blogs at their scheduled time, not at "now".
-- supabase-js cannot copy one column into another, so this lives in SQL.
--
-- Additive and safe on a live database.

create or replace function publish_due_blogs()
returns table (id uuid, slug text, title text)
language sql
security definer
set search_path = public, pg_temp
as $$
  update blogs
     set status = 'published',
         published_at = scheduled_at,
         scheduled_at = null
   where status = 'scheduled'
     and scheduled_at is not null
     and scheduled_at <= now()
  returning id, slug, title;
$$;

revoke all on function publish_due_blogs() from public, anon, authenticated;
grant execute on function publish_due_blogs() to service_role;
