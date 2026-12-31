# ACCESS_CONTROL Security Report

## Status: PASS (Fixed from MEDIUM)

## Findings
- Verified every dynamic `[id]` route and user/agent scoping boundary:
  - Agent loan & property routes enforce vertical flags (`can_access_loan`, `can_access_property`), `visibility_scope` (`assigned_only` vs `team_pool`), and `lead_vertical` isolation, ignoring client-supplied `assigned`/`assigned_to`.
  - User routes (`/api/loans/applications`, `/api/ai/ask`, `/api/leads/*`, `deleteUserAccount`) derive `user.id` strictly from `supabase.auth.getUser()`.
- **Fixed:**
  - Closed single-use recovery code TOCTOU race in `app/api/agent/auth/verify-totp/route.ts` by chaining `.select('id').maybeSingle()` on the conditional `UPDATE ... WHERE used_at IS NULL` and requiring a matched row before authenticating.
- **Note (Low):** Concurrent pool claims by two `team_pool` agents on `/api/agent/loan/applications/[id]`, `/api/agent/loan/callbacks/[id]`, and `/api/agent/property/leads/[id]` can be further hardened with an atomic `.is('assigned_to', null)` predicate inside the underlying update helpers.
