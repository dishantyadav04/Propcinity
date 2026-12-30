# DATABASE_ACCESS Fix Plan

## Changes
- `supabase/migrations/20261229180000_vibe_check_rls_hardening.sql` — enable RLS and revoke `anon`/`authenticated` on `project_daily_stats`, revoke `EXECUTE` on `admin_dashboard_stats()` from `public, anon, authenticated`, harden `search_path = public, pg_temp`.

## Verification Goals
- [x] Migration created and idempotent
- [ ] Migration applied to production Supabase
- [ ] Direct anon REST query to `/rest/v1/project_daily_stats` returns permission error / empty
- [ ] Direct anon RPC call to `/rest/v1/rpc/admin_dashboard_stats` returns 401/403 permission denied
