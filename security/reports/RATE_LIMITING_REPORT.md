# RATE_LIMITING Security Report

## Status: PASS (Fixed from MEDIUM)

## Findings & Fixes
- `lib/rate-limit.ts` uses Upstash Redis sliding-window limiters and fails closed in production when Redis is unconfigured.
- **Fixed:**
  1. `app/api/ai/ask/route.ts`: changed `catch` block from failing open (`{ limited: false }`) to returning `503` in production.
  2. `app/api/lookup/route.ts`: added `publicReadLimiter` at top of `GET` before `searchReraDossiers(q)` DB queries (previously DB queries ran unthrottled when cached snapshots matched).
  3. `app/api/agent/auth/verify-totp/route.ts`: added IP-level `agentLoginIpLimiter` before Redis `readPreAuthToken()`.
  4. `app/api/ai/embed-projects/route.ts`: wired up existing `aiEmbedLimiter`.
  5. `app/api/loans/otp/verify/route.ts`: added IP-only rate limit alongside IP+phone and phone-only limiters.
  6. `lib/rate-limit.ts`: gated `x-vercel-forwarded-for` trust on `process.env.VERCEL === '1'`.
