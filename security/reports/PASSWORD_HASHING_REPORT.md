# PASSWORD_HASHING Security Report

## Status: PASS (with MEDIUM architectural recommendation)

## Findings
- Consumer user accounts are managed by Supabase Auth (bcrypt).
- Agent portal passwords (`lib/agent-auth.ts`) use Node `scryptSync` with 16-byte random salt (`N=16384, r=8, p=1`, 64-byte derived key) and `timingSafeEqual`, plus AES-256-GCM encrypted TOTP secrets and HMAC-SHA256 hashed recovery codes.
- **Recommendations (follow-up):**
  1. Introduce a dedicated `ADMIN_SESSION_SECRET` env var for admin HMAC cookie signing instead of deriving the signing key from `SHA-256(ADMIN_PASSWORD)`.
  2. Consider migrating `scryptSync` to async `crypto.scrypt` with `N=32768` for new agent passwords.
