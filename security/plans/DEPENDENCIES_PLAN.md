# DEPENDENCIES Fix Plan

## Completed Changes
- Ran `npm audit fix` and aligned `@tiptap/*` to `3.35.3` — resolved all 4 CRITICAL advisories (`@sentry/nextjs`, `next`, `cross-spawn`, `vite`) and reduced total vulnerabilities from 74 to **14** (0 critical, 7 high, 7 moderate).

## Follow-Up Plan (Breaking / Major Upgrades)
- Upgrade `zod` v3 → v4 and `openai` v4 → v7 with full schema regression test run.
- Upgrade `resend` v4 → v6 and verify email template rendering.
- Replace pre-1.0 `api-anything` in `lib/rera/maharera-any.ts` with native `fetch()` to remove `playwright-core`, QuickJS WASM, and MCP SDK from production dependencies.
