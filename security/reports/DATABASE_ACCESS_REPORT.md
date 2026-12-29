# DATABASE_ACCESS Security Report

## Status: HIGH (Fix Migration Created — Pending Production Apply)

## Findings
1. **HIGH — Missing RLS on `project_daily_stats` (`supabase/migrations/20261110121500_project_daily_stats.sql`)**:
   - Table was created without `ENABLE ROW LEVEL SECURITY` and without revoking `anon`/`authenticated` privileges, allowing direct reads/writes via PostgREST with `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. **HIGH — `admin_dashboard_stats()` callable by `anon`/`authenticated` (`supabase/migrations/20261103120000_dashboard_stats.sql`)**:
   - `SECURITY DEFINER` function only ran `REVOKE ALL FROM public;`, leaving Supabase's explicit default grants to `anon` and `authenticated` intact, exposing internal CRM lead pipeline counts.
3. **MEDIUM — Direct `SELECT` on base `projects` table**:
   - `projects` has a public SELECT policy on published rows, exposing `trust_score`, `risk_label`, `publish_at`, and `embedding` if queried directly instead of via `projects_public`.
4. **LOW — `search_path` hygiene**:
   - `admin_dashboard_stats()` and `handle_new_user()` used `search_path = public` instead of `public, pg_temp`.

## Fix Applied
- Added idempotent migration [`supabase/migrations/20261229180000_vibe_check_rls_hardening.sql`](../../supabase/migrations/20261229180000_vibe_check_rls_hardening.sql) enabling RLS and revoking `anon`/`authenticated` access on `project_daily_stats`, revoking `EXECUTE` on `admin_dashboard_stats()` from `public, anon, authenticated`, and hardening `search_path = public, pg_temp`.

## What's already secure
- All 31 other tables (`user_profiles`, `user_intents`, `saved_projects`, `ai_chat_messages`, `user_finance_profiles`, `leads`, `contact_messages`, `advisors`, `advisor_recovery_codes`, `loan_applications`, `admin_audit_log`, etc.) have RLS enabled and properly scoped policies.
