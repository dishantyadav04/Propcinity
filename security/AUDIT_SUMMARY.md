# Propcinity Security Audit Summary (vibe-check)

Date: 2026-12-29  
Framework: [`benavlabs/vibe-check`](https://github.com/benavlabs/vibe-check) (v1.0.0 live scanner + 17-category AI code audit + rules in `AGENTS.md`)  
Live targets scanned: `https://www.propcinity.in` (incl. `/api/health`), `https://admin.propcinity.in/login`, `https://agent.propcinity.in/login`

---

## Live Scan Results (Pre-Deploy Baseline)

| Target | Passed | Failed | Warnings | Notes |
|---|---:|---:|---:|---|
| `https://www.propcinity.in` + `/api/health` | 17 | 2 | 2 | Fails: CSP `script-src` (`'unsafe-inline'`, `'unsafe-eval'`, `blob:`) & CSP wildcards in `connect-src`/`img-src`. Warns: Vercel/CDN `ACAO: *` on HTML/static assets (API `/api/health` PASS). |
| `https://admin.propcinity.in/login` | 16 | 2 | 2 | Same CSP fails & CDN `ACAO: *` warns; `.env`/`.git`/source maps/debug endpoints all PASS. |
| `https://agent.propcinity.in/login` | 16 | 2 | 2 | Same CSP fails & CDN `ACAO: *` warns; `.env`/`.git`/source maps/debug endpoints all PASS. |

> **Note:** Code fixes below tighten CSP `img-src`, `connect-src`, and `script-src` (`'unsafe-eval'` dev-only, `blob:` removed from `script-src`, all wildcards removed from `img-src`/`connect-src`). Re-run `python3 .agents/skills/vibe-check/scripts/check.py https://www.propcinity.in --api https://www.propcinity.in/api/health` after deploying to production to verify the live response headers.

## Dependency Audit (`npm audit`)

- **Before (`npm ci`):** **74 vulnerabilities** (4 CRITICAL, 56 HIGH, 14 MODERATE) — including CRITICAL `@sentry/nextjs` tunnel-route middleware bypass (`GHSA-mchm-gjx6-7h55`, directly affecting `tunnelRoute: "/monitoring"`) and CRITICAL `next` advisories (Image Optimization AVIF/SVG RCE, `next/og` RCE, Edge cookie exposure).
- **After (`npm audit fix` + `@tiptap/*@3.35.3`):** **14 vulnerabilities** (**0 CRITICAL**, 7 HIGH, 7 MODERATE — down from 74). Remaining advisories are semver-major upgrades (`zod` v3→v4, `openai` v4→v7, `resend` v4→v6, `@serwist/next` semver dep) documented in [DEPENDENCIES_REPORT.md](reports/DEPENDENCIES_REPORT.md).

---

## 17-Category Audit Matrix

| # | Category | Initial Severity | Post-Fix Status | Key Findings & Fixes | Report |
|---|---|---:|---:|---|---|
| 1 | SECRETS_EXPOSURE | LOW | **FIXED (PASS)** | Zero secrets in code/git history; `.env*` gitignored. Removed tracked `debug.log` & untracked `.opencode.json`. | [report](reports/SECRETS_EXPOSURE_REPORT.md) |
| 2 | DATABASE_ACCESS | **HIGH** | **FIXED (PENDING DB APPLY)** | `project_daily_stats` lacked RLS; `admin_dashboard_stats()` (`SECURITY DEFINER`) callable by `anon`/`authenticated`. Added migration `20261229180000_vibe_check_rls_hardening.sql`. | [report](reports/DATABASE_ACCESS_REPORT.md) |
| 3 | AUTH_MIDDLEWARE | MEDIUM | **FIXED (PASS)** | All 84 API routes verified (`isAdminAuthenticated`, `requireAgentSession`, `auth.getUser()`, fail-closed `CRON_SECRET`). Added server-component admin auth on preview/edit pages, timing-safe cron/health token checks, signature check on logout, removed `r2-test` `?bypass=true`, validated admin password type. | [report](reports/AUTH_MIDDLEWARE_REPORT.md) |
| 4 | ACCESS_CONTROL | MEDIUM | **FIXED (PASS)** | Agent vertical + `visibility_scope` (`assigned_only` vs `team_pool`) and user `auth.uid()` checks verified clean. Fixed single-use recovery code TOCTOU race in `/api/agent/auth/verify-totp`. | [report](reports/ACCESS_CONTROL_REPORT.md) |
| 5 | FRONTEND_SECRETS | MEDIUM | **FIXED (PASS)** | Zero secrets in client bundles or public source maps. Fixed Sentry Replay leaking PII on `admin.propcinity.in` & `agent.propcinity.in` subdomains; replaced dead Sentry `hideSourceMaps` option with `sourcemaps.deleteSourcemapsAfterUpload: true` and explicit `productionBrowserSourceMaps: false`. | [report](reports/FRONTEND_SECRETS_REPORT.md) |
| 6 | SSRF | LOW | **FIXED (PASS)** | Zero user-controlled SSRF. Enforced `https:` on optional `RERA_VENDOR_API_URL` and `encodeURIComponent(projectId)` in `lib/posthog-delete.ts`. | [report](reports/SSRF_REPORT.md) |
| 7 | CSRF | MEDIUM | **HARDENED** | Admin/agent cookies use `HttpOnly; Secure; SameSite=Strict`. Added `Secure` flag on HTTPS for `signup_next` cookie. Documented `/api/lookup?refresh=1` GET mutation & same-site Origin hardening plan. | [report](reports/CSRF_REPORT.md) |
| 8 | SECURITY_HEADERS | MEDIUM | **HARDENED** | Removed all wildcard origins from `img-src`/`connect-src`, removed duplicate `images.propcinity.in` and unused `overpass-api.de`/`tile.openstreetmap.org`, removed `blob:` and prod `'unsafe-eval'` from `script-src`, added `/api/contact` & `/api/loans/(.*)` to `no-store`. Nonce/SRI rollout for `'unsafe-inline'` planned. | [report](reports/SECURITY_HEADERS_REPORT.md) |
| 9 | CORS | PASS | **PASS** | Zero `Access-Control-*` headers in app code; live `*` on static assets is CDN default with no credentials. | [report](reports/CORS_REPORT.md) |
| 10 | RATE_LIMITING | MEDIUM | **FIXED (PASS)** | Made `/api/ai/ask` rate limiter fail-closed in prod; added `publicReadLimiter` before DB query in `/api/lookup`; added IP limiter before Redis in `/api/agent/auth/verify-totp`; wired `aiEmbedLimiter` in `/api/ai/embed-projects`; added IP-only cap in `/api/loans/otp/verify`; gated `x-vercel-forwarded-for` on `VERCEL === '1'`. | [report](reports/RATE_LIMITING_REPORT.md) |
| 11 | SQL_INJECTION | **HIGH** | **FIXED (PASS)** | Fixed raw PostgREST `.or()` filter injection in `/api/admin/contact` and incomplete `.or()` sanitization in `lib/lead-filters.ts`, `/api/admin/search`, `/api/agent/property/projects`, `services/rera-dossiers.ts`, `lib/admin-audit.ts` via shared `sanitizePostgrestSearch()`. | [report](reports/SQL_INJECTION_REPORT.md) |
| 12 | XSS | MEDIUM | **FIXED (PASS)** | Enforced `http(s):` scheme in `project-schema.ts`, `capture-format.ts`, and `safeHttpUrl()`; enforced `https:` in `SANITIZE_CONFIG` iframe filter; added read-time blog HTML sanitization; escaped JSON-LD in `app/layout.tsx`. | [report](reports/XSS_REPORT.md) |
| 13 | PAYMENT_WEBHOOKS | N/A | **N/A** | No payment gateway or billing webhooks exist in Propcinity. | [report](reports/PAYMENT_WEBHOOKS_REPORT.md) |
| 14 | FILE_UPLOADS | **HIGH** | **FIXED (PASS)** | Enforced full `RIFF....WEBP` + 8-byte PNG magic bytes + `try/catch` on `/api/admin/upload`; capped landmarks CSV import (2MB / 500 rows); verified R2 origin on delete; hardened CSV formula guard in `lib/csv.ts`. | [report](reports/FILE_UPLOADS_REPORT.md) |
| 15 | ERROR_HANDLING | MEDIUM | **FIXED (PASS)** | Removed raw `err.message` leaks in `/api/lookup`, `/api/admin/rera/fetch`, `/api/admin/projects`, `/api/ai/embed-projects`, and both cron routes; restricted `/auth/error` to allowlisted error codes. | [report](reports/ERROR_HANDLING_REPORT.md) |
| 16 | PASSWORD_HASHING | MEDIUM | **PASS (WITH NOTE)** | Agent passwords use `scrypt` + 16-byte salt + `timingSafeEqual`; TOTP encrypted with AES-256-GCM. Recommended adding separate `ADMIN_SESSION_SECRET` (decoupled from `ADMIN_PASSWORD`). | [report](reports/PASSWORD_HASHING_REPORT.md) |
| 17 | DEPENDENCIES | **CRITICAL** | **HARDENED (0 CRITICAL)** | Fixed all 4 CRITICAL advisories (`next`, `@sentry/nextjs`, `cross-spawn`, `vite`) via `npm audit fix`. Documented major-version upgrades (`zod`, `openai`, `resend`) and replacing pre-1.0 `api-anything`. | [report](reports/DEPENDENCIES_REPORT.md) |
| + | **Extra: Open Redirects** | **HIGH** | **FIXED (PASS)** | Fixed dot-segment bypass (`/.//evil.com`, `/..//evil.com`) in `safeInternalPath()`, fixed 308 open redirects in `proxy.ts` (`/admin//evil.com`, `/agent//evil.com`), and switched admin/agent login + signup pages to `safeInternalPath()`. | [report](reports/EXTRA_SURFACE_REPORT.md) |
| + | **Extra: Chrome Extension** | **HIGH** | **FIXED (HARDENED)** | Fixed `javascript:` URL & unescaped summary counts in `content.js`/`popup.js`, switched to closed Shadow DOM, enforced `event.isTrusted`, deferred auto-lookup when `autoShow=false`, hardened `background.js` path/origin validation and HTTPS-only remote `apiBase` in `options.js`. | [report](reports/EXTRA_SURFACE_REPORT.md) |

---

## Remaining Manual Verification (Action Required by Maintainer)

1. **Apply DB Migration in Production Supabase (HIGH PRIORITY):**
   - Run [`supabase/migrations/20261229180000_vibe_check_rls_hardening.sql`](../supabase/migrations/20261229180000_vibe_check_rls_hardening.sql) against production Supabase.
   - Verify with `curl`:
     ```bash
     # Should return 401/403 or permission denied (NOT rows or stats)
     curl -s "https://cdkuhqdpmawbqplhzrob.supabase.co/rest/v1/project_daily_stats?select=*" \
       -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"
     curl -s -X POST "https://cdkuhqdpmawbqplhzrob.supabase.co/rest/v1/rpc/admin_dashboard_stats" \
       -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"
     ```
2. **Re-run Live Scanner After Deploy:**
   ```bash
   python3 .agents/skills/vibe-check/scripts/check.py https://www.propcinity.in --api https://www.propcinity.in/api/health
   python3 .agents/skills/vibe-check/scripts/check.py https://admin.propcinity.in/login
   python3 .agents/skills/vibe-check/scripts/check.py https://agent.propcinity.in/login
   ```
   Verify `CSP fetch directives are restricted` now passes (0 wildcards in `connect-src`/`img-src`) and test maps (Carto basemaps), PostHog analytics, and GTM in browser DevTools for zero CSP violations.
3. **Post-Login Cookie & IDOR Manual Tests (`manual-checklist.md` #2, #4, #7):**
   - Log in to `www.propcinity.in`, `admin.propcinity.in`, and `agent.propcinity.in` and verify session cookie flags (`HttpOnly`, `Secure`, `SameSite=Strict/Lax`) in DevTools → Application → Cookies.
   - Test with two agent accounts (`assigned_only`) to confirm cross-agent lead/application access returns `403`.
4. **Planned Follow-Ups (Breaking / Architectural):**
   - Evaluate migrating CSP `script-src` off `'unsafe-inline'` using Next.js 16 nonce proxy or experimental SRI (`Content-Security-Policy-Report-Only` first) — see [SECURITY_HEADERS_PLAN.md](plans/SECURITY_HEADERS_PLAN.md).
   - Plan major dependency upgrades for `zod` v4, `openai` v7, and `resend` v6, and consider replacing `api-anything` with native `fetch()` in `lib/rera/maharera-any.ts`.
   - Consider adding a dedicated `ADMIN_SESSION_SECRET` env var (decoupled from `ADMIN_PASSWORD`).
   - Run `gitleaks detect --source . --verbose` locally (not installed on this VM) to double-check full git history.
