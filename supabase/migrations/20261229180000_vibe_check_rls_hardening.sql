-- Vibe-check security audit RLS & SECURITY DEFINER hardening
-- Fixes:
--   1. HIGH: Enable RLS on project_daily_stats and revoke direct anon/authenticated access.
--      (Views are written via SECURITY DEFINER RPC increment_project_view() and read via
--       admin API routes using service_role.)
--   2. HIGH: Revoke EXECUTE on admin_dashboard_stats() from anon & authenticated (previous
--      migration only revoked from PUBLIC, leaving Supabase's default anon/authenticated
--      grants intact so any anonymous caller could read internal CRM metrics).
--   3. LOW: Harden search_path = public, pg_temp on SECURITY DEFINER functions and
--      re-assert service_role-only grants on delete_user_data(uuid).

-- 1. Lock down project_daily_stats (deny all to anon/authenticated; service_role bypasses RLS)
alter table if exists public.project_daily_stats enable row level security;
revoke all on table public.project_daily_stats from public, anon, authenticated;

-- 2. Lock down admin_dashboard_stats() to service_role only + harden search_path
alter function public.admin_dashboard_stats() set search_path = public, pg_temp;
revoke all on function public.admin_dashboard_stats() from public, anon, authenticated;
grant execute on function public.admin_dashboard_stats() to service_role;

-- 3. Harden handle_new_user() search_path and re-assert delete_user_data(uuid) grants
do $$
begin
  if to_regprocedure('public.handle_new_user()') is not null then
    execute 'alter function public.handle_new_user() set search_path = public, pg_temp';
  end if;
  if to_regprocedure('public.delete_user_data(uuid)') is not null then
    execute 'revoke all on function public.delete_user_data(uuid) from public, anon, authenticated';
    execute 'grant execute on function public.delete_user_data(uuid) to service_role';
  end if;
end $$;
