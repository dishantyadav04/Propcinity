# SECURITY_HEADERS Fix Plan

## Completed Changes
- `next.config.ts` — removed wildcards/duplicates from `img-src`/`connect-src`, removed `blob:` and production `'unsafe-eval'` from `script-src`, explicit `productionBrowserSourceMaps: false`, replaced dead `hideSourceMaps` with `sourcemaps.deleteSourcemapsAfterUpload: true`.
- `lib/http-headers-config.ts` — added `/api/contact` and `/api/loans/(.*)` to `NO_STORE_SOURCES`.

## Follow-Up Plan (Removing `'unsafe-inline'` from `script-src`)
1. Audit inline scripts (`app/layout.tsx` theme/splash script, `ConsentGatedGoogle.tsx`, Next.js hydration scripts).
2. Decide between Next.js 16 per-request nonces in `proxy.ts` (note: forces dynamic rendering on pages) or `experimental.sri` hash-based CSP (preserves SSG/ISR for SEO project/blog pages).
3. Ship the stricter policy as `Content-Security-Policy-Report-Only` first, verify zero console violations across core user/admin/agent flows, then switch to enforcing `Content-Security-Policy`.

## Verification Goals
- [x] Zero wildcards in `connect-src` and `img-src`
- [x] No `'unsafe-eval'` or `blob:` in production `script-src`
- [ ] Re-run `check.py` after production deploy
