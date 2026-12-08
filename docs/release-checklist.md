# Propcinity Consulting Platform — Release & Rollout Checklist

## 1. Database Migrations (Run in Exact Order on Staging -> Production)

All migrations are additive, idempotent where possible, and safe on a live database:

1. `supabase/migrations/20261209120000_buyer_profiles.sql` — `buyer_profiles` table + owner-only RLS.
2. `supabase/migrations/20261209121000_locality_metrics.sql` — `locality_metrics`, `locality_outlooks`, `locality_risk_flags`, `locality_stale_reports` + RLS.
3. `supabase/migrations/20261210120000_advisor_platform.sql` — extends `advisors`, adds `current_advisor_id()`, `current_staff_role()`, `advisors_public`, `cases` (with `source_lead_id`), `case_events`, `case_messages` (Realtime enabled), `advisor_private_notes`, `verification_summaries` + RLS.
4. `supabase/migrations/20261211120000_case_workflows.sql` — `case_documents`, `case_negotiations`, `case_tracking_milestones`, `case_snagging_items` + RLS.
5. `supabase/migrations/20261212120000_dpdp_delete_extension.sql` — extends `delete_user_data(uuid)` RPC to delete `buyer_profiles` and `cases` (cascading child consulting tables).

## 2. Environment Configuration

- Verify `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RESEND_API_KEY`.
- Configure optional subdomains in Vercel + DNS:
  - `ADVISOR_HOST=advisor.propcinity.in` & `NEXT_PUBLIC_ADVISOR_URL=https://advisor.propcinity.in` (also add `https://advisor.propcinity.in/advisor/accept-invite` and `/advisor/login` to Supabase Auth Redirect URLs).
  - `ADMIN_HOST=admin.propcinity.in` & `NEXT_PUBLIC_ADMIN_URL=https://admin.propcinity.in` (serves `/admin/*` cleanly from `https://admin.propcinity.in/` with host-scoped `admin_session` cookie and `noindex, nofollow`).
- Ensure Supabase Auth invite emails point to `/advisor/accept-invite`.
- Verify CSP `connect-src` allows `wss://*.supabase.co` for Realtime case chat.

## 3. Progressive Feature Flag Flip Order

Keep every flag `false` on initial deploy, then enable in stages:

1. **Internal & Advisor Pilot:**
   - `NEXT_PUBLIC_FLAG_ADVISOR_PLATFORM=true`
   - Invite 2-3 advisors & 1 licensed `legal_reviewer` from `/admin/advisors`. Verify RLS isolation (Advisor A cannot read Advisor B's cases).
   - Seed locality indicators + sources + last-updated dates in `/admin/localities`.
2. **Buyer Acquisition & Decision Flow:**
   - `NEXT_PUBLIC_FLAG_CONSULTING_SHELL=true`
   - `NEXT_PUBLIC_FLAG_DECISION_PROFILE=true`
   - `NEXT_PUBLIC_FLAG_SHORTLIST=true`
   - `NEXT_PUBLIC_FLAG_DECISION_ROOM=true`
3. **Shared Case File & Legal Gate:**
   - `NEXT_PUBLIC_FLAG_CASE_FILE=true`
   - `NEXT_PUBLIC_FLAG_VERIFICATION=true`
   - `NEXT_PUBLIC_FLAG_TRACKING=true`
4. **Post-Handover Add-Ons:**
   - `NEXT_PUBLIC_FLAG_NEARBY_WORKS_ALERTS=true`
   - `NEXT_PUBLIC_FLAG_AFTER_SALE_HUB=true`

## 4. Rollback Notes

- Every consulting surface is gated behind `NEXT_PUBLIC_FLAG_*` flags; flipping a flag back to `false` restores the previous buyer experience without rolling back additive database migrations.
- Existing Admin CMS pages (`/admin`, `/admin/leads`, `/admin/team`, `/admin/projects/**`, `/admin/builders/**`, `/admin/blogs/**`, `/admin/users/**`, `/admin/contact`, `/admin/activity`) and `ActingAsSelector` remain completely untouched and continue operating independently.

## 5. Open Product Decisions to Confirm Before General Launch

- Confirm final Pune city-launch locality list and initial data-source update cadence (default staleness threshold is 90 days in `lib/locality-scoring.ts`).
- Validate `LOCALITY_GOAL_WEIGHTS` (`live_in` vs `invest`) with early Pune buyers and advisors.
- Confirm licensed advocate legal-panel SLA turnaround and exact wording for red-flag disclaimer.
- Decide whether to serve Advisor Workspace on a dedicated `advisor.<domain>` subdomain or `/advisor` on the primary domain.
