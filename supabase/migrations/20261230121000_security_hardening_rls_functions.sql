-- Security hardening migration addressing Supabase Database Linter findings:
-- 1. Explicitly enforce RLS on public.project_daily_stats in migration history.
-- 2. Revoke public/anon/authenticated EXECUTE on internal SECURITY DEFINER functions
--    (e.g., get_lead_stats, handle_new_user, rls_auto_enable) so they cannot be invoked via /rest/v1/rpc/*.
-- 3. Pin explicit search_path on functions to prevent search_path hijacking.

alter table if exists public.project_daily_stats enable row level security;

do $$
begin
  -- Revoke EXECUTE on internal SECURITY DEFINER functions from PUBLIC, anon, authenticated
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'get_lead_stats' and p.pronargs = 0) then
    revoke execute on function public.get_lead_stats() from public, anon, authenticated;
    grant execute on function public.get_lead_stats() to service_role;
    alter function public.get_lead_stats() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'handle_new_user' and p.pronargs = 0) then
    revoke execute on function public.handle_new_user() from public, anon, authenticated;
    alter function public.handle_new_user() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'rls_auto_enable' and p.pronargs = 0) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
    alter function public.rls_auto_enable() set search_path = public, pg_temp;
  end if;

  -- Pin search_path on remaining helper/trigger functions
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'set_blogs_updated_at' and p.pronargs = 0) then
    alter function public.set_blogs_updated_at() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'set_updated_at' and p.pronargs = 0) then
    alter function public.set_updated_at() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'record_slug_change' and p.pronargs = 0) then
    alter function public.record_slug_change() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'update_loan_applications_updated_at' and p.pronargs = 0) then
    alter function public.update_loan_applications_updated_at() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'generate_booking_ref' and p.pronargs = 0) then
    alter function public.generate_booking_ref() set search_path = public, pg_temp;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'increment_blog_views' and p.pronargs = 1) then
    alter function public.increment_blog_views(text) set search_path = public, pg_temp;
  end if;
end $$;

notify pgrst, 'reload schema';
