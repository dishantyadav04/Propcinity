# DEPENDENCIES Security Report

## Status: HARDENED (Fixed from CRITICAL — 0 CRITICAL remaining)

## Findings & Fixes
- `package-lock.json` is committed in git.
- **Before `npm audit fix`:** 74 vulnerabilities (4 CRITICAL, 56 HIGH, 14 MODERATE), including CRITICAL `@sentry/nextjs` tunnel-route middleware bypass (`GHSA-mchm-gjx6-7h55`) and CRITICAL `next` advisories (Image Optimization AVIF/SVG RCE, `next/og` RCE, Edge cookie leak).
- **After (`npm audit fix` + `@tiptap/*@3.35.3`):** All 4 CRITICAL advisories resolved; total reduced from 74 → **14** (**0 CRITICAL**, 7 HIGH, 7 MODERATE).
- **Remaining semver-major items (require planned migration & testing):**
  - `zod` v3 → v4 (`GHSA-mrhx-c7xc-m3w5`, breaking API changes across schemas)
  - `openai` v4 → v7 (depends on `zod`)
  - `resend` v4 → v6 (transitive `@react-email/render` / `htmlparser2`)
  - `api-anything@^0.12.0` (pre-1.0 package pulling `playwright-core`, `quickjs-emscripten-core`, and `@modelcontextprotocol/sdk` into production — recommend replacing with native `fetch()` in `lib/rera/maharera-any.ts`).
