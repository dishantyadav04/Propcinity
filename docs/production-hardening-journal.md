# Production hardening journal

Date: 2026-11-09
Scope: T1–T22 launch-readiness checklist for Propcinity.

This journal records what changed, why, and what is still outstanding. It is
intended to be the review trail for the single hardening commit.

## Verification

Run from the repository root:

```bash
npm run typecheck
npx eslint . --quiet
npm test
npx playwright install chromium   # first run only
npm run test:e2e
```

Last verified results:

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npx eslint . --quiet` | Passed (0 errors) |
| `npm test` | 24 files, 137 tests passed |
| `npm run test:e2e` | 4 Playwright smoke tests passed |
| `npm run build` | Passed |

## Applied to production (2026-11-09)

`supabase/manual/20261109_hardening_apply.sql` was run in the Supabase SQL
editor. Verified afterwards:

- `leads_project_id_fkey` is `FOREIGN KEY (project_id) REFERENCES
  projects(id) ON DELETE SET NULL`.
- No INSERT policies remain on `leads` or `contact_messages`; only SELECT
  policies are present.
- `projects_embedding_hnsw_idx` exists using HNSW; the old ivfflat
  `projects_embedding_idx` is gone.
- `match_projects` now applies a `0.20` similarity floor.

## Decisions taken

- **T7 migration**: created but **not applied**. Applying it requires a live
  Supabase policy/FK review first.
- **T13e**: added **price-per-sqft only**. Builder-trust scoring and
  `workLocation` scoring were deliberately left out.
- **T19**: **hybrid** SEO model. Public summary + structured data stay
  crawlable; deeper sections stay behind the existing `GuestGate` lock/blur
  treatment.
- **T22**: added both a QR library (`qrcode.react`) and Playwright browser
  smoke tests.
- **Commits**: one squashed hardening commit, after this journal.

## Task log

### T1 — Admin authentication
- Production login requires TOTP; returns `503` when `ADMIN_TOTP_SECRET` is
  missing instead of silently downgrading.
- TOTP replay protection via `verifyTotpCodeOnce`.
- `lib/admin-auth.ts`: missing secret returns `false`; signatures are length
  checked before `timingSafeEqual`.

### T2 — Admin project mutations
- `adminDeleteProject` checks fetch/delete errors, maps FK violations
  (`23503`) to a clear "Cannot delete" error, and moves R2 cleanup into
  `after()`.
- `adminTogglePublished` / `adminUpdateProject` throw on failure.
- `/api/admin/projects` DELETE returns `409` for blocked deletes and `500`
  otherwise; PATCH is wrapped in try/catch.

### T3 — Lead email side effects
- Qualification and callback emails moved into `after()`.
- PostHog `shutdown()` moved into the qualification route's `after()`.

### T4 — Safe redirects
- Added `lib/safe-redirect.ts` and `tests/safe-redirect.test.ts`.
- Applied to sign-in, phone auth, auth callback, and auth confirm flows.

### T5 — Analytics consent and privacy
- Added `components/analytics/ConsentGatedGoogle.tsx`; GTM/GA and the noscript
  pixel are no longer loaded unconditionally.
- PostHog starts opted out; pageviews fire only after opt-in; opt-out path
  fixed.
- `sendDefaultPii: false` in all Sentry configs; trace sample rate is
  env-driven on server/edge.

### T6 — Docs, CI, environment
- README admin section rewritten; CI uses `ADMIN_PASSWORD`, runs unit tests,
  and now also runs browser smoke tests.
- `.gitignore` keeps `.env.example`; `.env.example` documents
  `ADMIN_TOTP_SECRET`, `HEALTH_CHECK_TOKEN`, `ENABLE_DEBUG_ROUTES`, and
  `SENTRY_TRACES_SAMPLE_RATE`.

### T7 — Public insert policies (applied 2026-11-09)
- Added `supabase/migrations/20261108000000_tighten_public_inserts.sql` and the
  consolidated manual apply script `supabase/manual/20261109_hardening_apply.sql`.
- Applied in production. Verified: no public INSERT policies remain on `leads`
  or `contact_messages`; `leads_project_id_fkey` is `ON DELETE SET NULL`.

### T8 — Contact form
- Added `contactLimiter` to `lib/rate-limit.ts`.
- Contact route uses fail-closed `checkRateLimit` and sends an ops alert via
  `sendContactMessageAlert` inside `after()`.

### T9 — AI ask route
- Read-only quota check; no charge/cache when `provider === 'none'` (`503`).
- `AI_DAILY_LIMIT` configurable (default 10); Redis failures fail closed.
- Generic `500` responses; context-aware SHA-256 cache key; safe `ILIKE`
  term; word-boundary location matching.
- `lib/openai.ts` caps `max_tokens` at 600; commission prompt wording is
  honest about how Propcinity is paid.

### T10 — CSV exports
- Already compliant (chunks all rows, formula-safe cells, UUID validation,
  safe JSON parsing). No change.

### T11 — Lead upgrades and dedupe
- Qualification upgrade path saves `name`/`phone`/`email`.
- Callback duplicate checks limited to 24 hours and include guest-phone
  dedupe.

### T12 — Dead AI ranking code
- Deleted `/api/ai/rank`, `/api/ai/embed`, and `lib/ai-rank-cache.ts`.
- Removed embedding fetch, profile preference imports, storage keys,
  `rankAI`, `rankWithOpenAI`, the PUT handler, and
  `intentToEmbeddingText`.

### T13 — Match scoring correctness
- Per-unit `scoreMatchedUnit`; new `scoreLocation`.
- `specified` flag added to every criterion; scoring renormalizes over
  specified factors and returns a neutral 50 when nothing is specified.
- `MatchBreakdown` shows "Not specified" and the add-preferences prompt.
- Legacy `getMatchDetails` / `scoreByIntent` / `getMatchPercent` removed.
- Tests updated and expanded.

### T13e — Price per sqft
- Added `pricePerSqft` as a seventh criterion.
- Target rate is derived from the buyer's max budget and the typical carpet
  area for their selected BHK (`1BHK` 600, `2BHK` 1000, `3BHK` 1400,
  `4BHK` 2000, `5BHK` 2600 sqft; studio 400).
- Score compares the project's best unit rate (`price / area`, falling back to
  stored `pricePerSqFt`) against that target:
  - within target: 100
  - up to 15% over: 80
  - up to 30% over: 55
  - further over: scaled down to 0
- Added to onboarding importance ratings (default 3), labels, icons, the
  homepage explainer, and tests.
- Builder-trust and `workLocation` factors were intentionally not added.

### T14 — Public API protection
- Added `publicReadLimiter`.
- `/api/projects` is rate-limited and clamps/buckets filters.
- `/api/projects/[slug]` is rate-limited and validates the slug with a regex
  before querying (404 on invalid).

### T15 — CSP and output safety
- CSP `frame-src` allows YouTube/Vimeo.
- Removed `api.openai.com` from `connect-src` and dropped
  `X-XSS-Protection`.
- Image hosts are explicit (`images.propcinity.in`, the project Supabase
  host).
- Sanitizer `'*'` rule limited to `class`.
- JSON-LD escapes `<` in the blog page and project detail page.

### T16 — Admin settings removal
- Deleted `app/admin/settings/` and `app/api/admin/settings/`; removed the
  Settings sidebar link and import.

### T17 — Saved projects sync
- Dashboard saved-projects sync treats the server as the source of truth.
- `syncSaveToSupabase` reverts the optimistic local change and shows a toast
  on failure.

### T18 — Catalog scaling (partial / blocked)
- Not completed: slim listing projection, pagination, and versioned cache
  keys are still pending.
- Safe follow-ups are listed below.

### T19 — SEO vs gated content (hybrid)
- Confirmed the existing hybrid model:
  - Public summary, metadata, and `RealEstateListing` JSON-LD are rendered
    server-side and remain crawlable.
  - Legal, RERA, builder, and pros/cons sections are wrapped in `GuestGate`,
    which blurs and locks them for guests.
- No structural rewrite was needed; the decision is now explicit.

### T20 — Migrations and schema docs (SQL applied; CLI steps pending)
- Renamed every migration to a unique 14-digit version so ordering is
  deterministic.
- Fixed schema docs headers/columns (`price`, `logo_url`).
- Applied in production: replaced the ivfflat embedding index with
  `projects_embedding_hnsw_idx` (HNSW) and set a `0.20` similarity floor in
  `match_projects`.
- Still pending: baseline dump and `migration repair` (Supabase CLI against
  production), plus optional threshold tuning after observing AI results.

### T21 — Tests
- Added `tests/admin-auth.test.ts`, `tests/ai-ask.test.ts`,
  `tests/admin-delete-project.test.ts`, and `tests/safe-redirect.test.ts`.
- CSV tests already existed.

### T22 — Accessibility, QR, and browser tests
- Replaced `text-[8/9/10px]` with `text-xs`.
- Replaced `outline-none` with a visible focus ring
  (`focus-visible:outline-none focus-visible:ring-2`).
- `AIResponse` uses `whitespace-pre-line` and a conditional badge.
- RERA section now renders a scannable QR code with `qrcode.react`; the
  external `api.qrserver.com` host was removed from the CSP.
- Added `playwright.config.ts` and `e2e/smoke.spec.ts` (health endpoint,
  about page, FAQ page, 404 route).
- Added `npm run test:e2e` / `npm run test:e2e:ui` and a CI browser job.

## Outstanding items

| Item | What is needed |
| --- | --- |
| T18 | Decide on listing pagination + slim projection + versioned cache keys; then implement. |
| T20 | Baseline dump and `migration repair` still need the Supabase CLI against production; the similarity threshold can be tuned after observing AI results. |

T7 and the T20 SQL are applied. The manual apply script
`supabase/manual/20261109_hardening_apply.sql` remains in the repo and is
idempotent, so it is safe to re-run.

## Notes

- No SQL was run against production.
- Schema changes are only in `supabase/migrations/`.
- The price-per-sqft target is a heuristic and is labelled as a value signal,
  not a valuation or investment estimate.
- Playwright tests are intentionally DB-free so they can run on a clean CI
  checkout with placeholder environment variables.
