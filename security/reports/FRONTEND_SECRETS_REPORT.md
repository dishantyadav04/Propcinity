# FRONTEND_SECRETS Security Report

## Status: PASS (Fixed from MEDIUM)

## Findings
- Zero server-only secrets appear in `components/`, `hooks/`, `'use client'` modules, `public/`, or `extensions/`.
- Live scan confirmed 0 public `.js.map` source maps across all 3 origins.
- **Fixed:**
  1. `instrumentation-client.ts` previously disabled Sentry Replay only when `pathname.startsWith('/admin')`, which is always `false` on `admin.propcinity.in` (and ignored `agent.propcinity.in`), exposing lead/borrower PII in session replays. Now disables Replay whenever `isAdminHost(host)`, `isAgentHost(host)`, `/admin`, or `/agent` matches.
  2. Replaced removed Sentry `hideSourceMaps: true` option in `next.config.ts` with `sourcemaps: { deleteSourcemapsAfterUpload: true }` and explicitly set `productionBrowserSourceMaps: false`.
