# SECURITY_HEADERS Security Report

## Status: HARDENED (MEDIUM — pending nonce/SRI migration for `script-src 'unsafe-inline'`)

## Live Scan Baseline
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, HTTPS 308 redirect, static asset headers, and `Permissions-Policy` all **PASS**.
- **Live Scan Failures:**
  1. `script-src` had `'unsafe-inline'`, `'unsafe-eval'`, and `blob:`.
  2. `connect-src` and `img-src` had wildcard subdomains (`*.basemaps.cartocdn.com`, `*.tile.openstreetmap.org`, `*.supabase.co`, `*.r2.dev`, `*.r2.cloudflarestorage.com`) plus duplicate `images.propcinity.in`.

## Fixes Applied (`next.config.ts` & `lib/http-headers-config.ts`)
- Removed `blob:` from `script-src` (scoped to `worker-src` only) and restricted `'unsafe-eval'` to `NODE_ENV === 'development'` only.
- Removed all wildcard subdomains and duplicates from `img-src` and `connect-src` (pinned exact `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_R2_PUBLIC_URL`, and explicit Carto shards `a–d.basemaps.cartocdn.com`; removed unused `overpass-api.de` and `tile.openstreetmap.org`).
- Added `/api/contact` (exact) and `/api/loans/(.*)` to `NO_STORE_SOURCES` in `lib/http-headers-config.ts`.
- See [plans/SECURITY_HEADERS_PLAN.md](../plans/SECURITY_HEADERS_PLAN.md) for the staged `Content-Security-Policy-Report-Only` rollout to remove `'unsafe-inline'` via nonces or Next.js SRI.
