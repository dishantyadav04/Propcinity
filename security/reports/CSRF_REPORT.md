# CSRF Security Report

## Status: HARDENED (MEDIUM residual advisory)

## Findings
- `admin_session`, `agent_session`, and `agent_pre_auth` cookies all set `httpOnly: true`, `secure: NODE_ENV === 'production'`, `sameSite: 'strict'`, host-only domain.
- Server Action `deleteUserAccount` is protected by Next.js built-in Origin/Host verification.
- **Fixed:**
  - Added `; Secure` when on HTTPS to `signup_next` cookie in `app/auth/signup/page.tsx` and sanitized `next` via `safeInternalPath()`.
- **Remaining advisory:**
  - `GET /api/lookup?refresh=1` triggers a live MahaRERA refresh and DB snapshot upsert over `GET` (mitigated by `reraLookupLimiter`, but consider moving forced refresh to `POST` or adding a per-`reraId` cooldown).
  - Consider adding `Origin` / `Content-Type: application/json` enforcement on cookie-authenticated user POST routes (`/api/ai/ask`, `/api/loans/applications`) for defense against same-site subdomain CSRF.
