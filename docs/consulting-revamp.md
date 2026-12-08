# Propcinity Consulting Platform — Codebase Audit & Revamp Blueprint

> **Status:** Task 1 Audit Complete — **Awaiting Approval before Phase 0/1 code changes.**  
> **Base repo:** `Propcinity` (Next.js 16.2.7 App Router, React 19, TypeScript 5.8, Supabase SSR/Auth/RLS/Realtime/pgvector, Tailwind 3.4, Vitest 4.1, Playwright 1.65)  
> **Design spec:** [`/design/DESIGN.md`](../design/DESIGN.md) and 20 exported Stitch screens in [`/design/stitch/manifest.json`](../design/stitch/manifest.json)

---

## 1. Non-Negotiable Product & Engineering Guardrails

1. **Zero commission / fee / pricing logic:** Free for buyers; developer commission is strictly off-platform. No pricing tiers, payment flows, or commission columns (note: `20261112140000_remove_revenue_commission.sql` already stripped legacy commission columns). Commission is never an input to ranking, locality scoring, or advisor assignment.
2. **Consulting-first IA (no listing grids):** Buyers move through *Decision Profile -> Curated Shortlist (5–10 picks) -> Decision Room -> Advisor Chat -> Site Visit -> Licensed Advocate Verification Gate -> Negotiate & Book -> Loan/Payment Plan -> Registration -> Tracking -> Handover -> After-sale*. Inventory only appears as a curated shortlist or a quiet secondary "Browse all" view.
3. **Evidence & legal integrity:** Every locality indicator carries a mandatory `source` and `updated_at` (with stale badge past threshold). Future outlooks are Low / Base / High ranges with explicit assumptions—never guaranteed returns. Any red locality risk flag caps locality score at **60**. No demographic, caste, religion, or community data in any score. AI never gives legal or tax advice; verification sign-off is restricted to human `legal_reviewer` advocates and clearly attributed in UI.
4. **Full preservation of existing Admin CMS:** **No essential existing Admin CMS feature, route, auth mechanism, `ActingAsSelector`, lead history, builder/project/blog CMS, or audit log will be deleted.** All new Admin capabilities (`/admin/advisors`, `/admin/cases`, locality freshness fields, stale-data review queue) are strictly additive.
5. **Security & quality gates:** `supabase.auth.getUser()` on server (never `getSession()`); roles in `app_metadata`; `createAdminSupabaseClient()` strictly server-only after authz; Zod input validation; Upstash rate limiting (`lib/rate-limit.ts`); zero PII in logs; `npm run typecheck`, `npm test`, `npx eslint . --quiet`, and `npm run check:no-emoji` green on every PR.

---

## 2. Baseline Quality Gate Report

Verified on freshly cloned `main` (2026-12-08):

| Check | Command | Status | Details |
|---|---|---|---|
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **PASS** (exit 0) | Zero type errors |
| Unit & API tests | `npm test` (`vitest run`) | **PASS** (exit 0) | **46 test files, 268 tests passed** (5.44s) |
| ESLint | `npx eslint . --quiet` | **PASS** (exit 0) | Zero errors (respects `eslint-suppressions.json`) |
| No-emoji guard | `npm run check:no-emoji` | **PASS** (exit 0) | Scans `app/` and `components/` (`*.ts`, `*.tsx`, `*.css`) |

**Environment notes:**
- Local runtime is Node `v25.2.0` (`package.json` declares `engines.node: 24.x` — emits `EBADENGINE` warning on `npm ci`, non-blocking).
- `vitest.config.ts` emits a benign Vite native config loader warning (non-blocking).
- `tests/seo-route-coverage.test.ts` enforces that **every static `app/**/page.tsx`** is explicitly listed in `PUBLIC_STATIC_PATHS`, `PRIVATE_PATHS`, or `NOINDEX_PATHS` in `lib/seo.ts`. Every new consulting/advisor route must update `lib/seo.ts`.

---

## 3. Codebase Audit (KEEP / REFACTOR / REPLACE / DELETE)

### 3.1 `app/` Routes

#### Public & Buyer App Routes
| Route | LOC | Action | Reason & Target |
|---|---:|---|---|
| `app/page.tsx` | 347 | **REPLACE** | Rebuild as Consulting Home ("Decide, don't scroll.") per `design/stitch/home/{desktop,mobile}.html`. Remove listing-portal framing; ship behind `consulting_shell`. |
| `app/explore/page.tsx` + `layout.tsx` + `loading.tsx` | 12 (+1,153 client) | **REPLACE → REDIRECT** | Listing-grid browse experience conflicts with consulting pivot. Once `/shortlist` lands (Phase 4), 301-redirect `/explore` -> `/shortlist`, keeping a secondary "Browse all" view at `/shortlist/all` (or `?view=all`) using extracted search/filter pieces. |
| `app/compare/page.tsx` + `layout.tsx` | 1,206 | **REPLACE → REDIRECT** | Monolithic 1,206-line comparison page. Rebuild as modular `/decision-room` (Phase 4) with Verdict banner + sticky Advisor Panel per `design/stitch/decision-room/*`, then 301 `/compare` -> `/decision-room`. |
| `app/projects/[slug]/page.tsx` + `layout.tsx` + `loading.tsx` | server + 1,365 client | **REFACTOR** | Keep SEO, JSON-LD structured data, and `proxy.ts` slug redirect/404 handling. Decompose `ProjectDetailClient` into consulting brief section components matching `design/stitch/project-brief/*` (Verdict -> Fit/Watch-out -> Price & All-in Cost -> Locality Report -> RERA -> Units -> Timeline + sticky Advisor CTA). |
| `app/dashboard/page.tsx` | 333 | **REPLACE → REDIRECT** | Currently a personalized listing-card grid with reject/restore picks. Replace with `/case` ("My Case" shared buyer-advisor case file, Phase 5C) and 301 `/dashboard` -> `/case`. Also update `proxy.ts` signed-in `/` redirect once `case_file` is live. |
| `app/onboarding/page.tsx` | 33 (+955 form) | **REFACTOR → SUPERSEDE** | Keep working while `decision_profile` is off; build new conversational stepper at `/start` (Phase 2) reusing `UserIntentForm` persistence/validation/location loading, then redirect `/onboarding` -> `/start`. |
| `app/ai-chat/page.tsx` + `layout.tsx` | 607 | **REFACTOR** | Currently a standalone 5-msg/day AI chat. Fold into `/case` (Messages tab with human advisor handoff + explicit "not legal or tax advice" disclaimer) in Phase 5C; keep `/ai-chat` as a thin redirect or standalone AI entry gated by `case_file`. |
| `app/locations/[city]/[locality]/page.tsx` | 111 | **REFACTOR** | Keep SEO/JSON-LD/indexability gate (`isLocalityIndexable`). Upgrade in Phase 3 to display the 7-indicator Locality Score Ring (red-flag cap at 60), Low/Base/High 5-year range bar with assumptions, risk flags, and mandatory `source` + `updated_at` footnotes instead of a plain 2-col project grid. |
| `app/blogs/page.tsx` + `app/blogs/[slug]/page.tsx` | — | **REFACTOR** | Keep DB table, slugs, and SEO intact; evolve presentation into Consulting Guides (`/guides` + `/blogs` kept/aliased so existing SEO URLs never break). |
| `app/saved/page.tsx` | — | **REFACTOR** | Keep protected; link into `/shortlist` and `/case` so buyers don't lose previously saved projects. |
| `app/profile/**` (`page`, `personal-info`, `preferences`, `privacy`) | — | **KEEP + EXTEND** | Keep auth/preferences/DPDP deletion UI. Extend `profile/privacy/actions.ts` and `delete_user_data` RPC in Phase 7 for new tables (`buyer_profiles`, `cases`, `case_events`, `case_messages`, `verification_summaries`). |
| `app/about`, `app/faq`, `app/contact` | — | **REFACTOR** | Rewrite copy for consulting positioning (zero brokerage bias, licensed advocate verification, human advisor model). |
| `app/privacy-policy`, `app/terms-and-conditions`, `app/cookies` | — | **KEEP + UPDATE** | Update in Phase 7 for DPDP Act 2023 disclosures covering buyer decision profiles, case documents, advisor access, and deletion scope. |
| `app/auth/**` (`signin`, `signup`, `phone`, `callback`, `confirm`, `forgot-password`, `reset-password`, `verify-email`, `error`) | — | **KEEP** | Buyer authentication stays separate from Advisor auth (`/advisor/login`, `/advisor/accept-invite`). |
| `app/llms.txt/route.ts`, `app/sitemap.ts`, `app/robots.ts`, `app/manifest.ts`, `app/sw.ts`, `app/offline`, `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` | — | **REFACTOR / KEEP** | Rewrite `llms.txt` copy (Phase 1); add new public routes to `lib/seo.ts` & `sitemap.ts`; ensure `/advisor` is blocked in `robots.ts` and `X-Robots-Tag: noindex, nofollow`. |

#### Existing Admin CMS Routes (ALL KEPT — Strictly Additive)
| Route | Action | Reason |
|---|---|---|
| `app/admin/layout.tsx`, `app/admin/login/page.tsx`, `app/admin/page.tsx` | **KEEP** | Hardened HMAC + TOTP + Redis auth, overview stats, command palette, header, and `ActingAsSelector` stay intact. |
| `app/admin/leads/page.tsx` | **KEEP + EXTEND** | Keep full lead CRM (table, board, filters, drawer, quick log, CSV export, SLA views). Add non-destructive "Convert to Case" action in Phase 5B without deleting lead history. |
| `app/admin/team/page.tsx` | **KEEP + CROSS-LINK** | Keep existing team lead-stats view intact (or link seamlessly to `/admin/advisors` in Phase 5A) so existing workflows and `tests/admin-team.test.ts` never break. |
| `app/admin/projects/**` (`page`, `new`, `[id]/edit`, `[id]/preview`, `[id]/analytics`) | **KEEP** | Essential project inventory CMS, CSV import, preview, clone, scheduled publish, and analytics. |
| `app/admin/builders/**`, `app/admin/blogs/**`, `app/admin/users/**`, `app/admin/contact/page.tsx`, `app/admin/activity/page.tsx` | **KEEP** | All essential Admin CMS, user inspection, contact inbox, and audit log screens remain untouched. |
| `app/api/admin/**` (all 26 route files) | **KEEP** | Preserve all existing endpoints (including `app/api/admin/advisors/route.ts` GET/POST/PATCH). Add new endpoints alongside them (`/api/admin/advisors/invite`, `/api/admin/advisors/[id]`, `/api/admin/advisors/[id]/resend-invite`, `/api/admin/cases/**`, `/api/admin/localities/metrics`, `/api/admin/localities/stale-flags`). |
| `app/api/ai/**`, `app/api/blogs/**`, `app/api/contact`, `app/api/cron/**`, `app/api/health`, `app/api/leads/**`, `app/api/locations/**`, `app/api/nearby`, `app/api/projects/**` | **KEEP + EXTEND** | Preserve all existing public/cron APIs. Add legal/tax guardrails to `app/api/ai/ask/route.ts` and add case-creation hook option to `app/api/leads/qualify/route.ts`. |

---

### 3.2 `components/` Audit

| Component / Directory | LOC | Action | Reason |
|---|---:|---|---|
| `components/property/ExploreClient.tsx` | 1,153 | **DECOMPOSE / REFACTOR** | Too large and centered on an infinite/paginated listing grid. Extract reusable filter/search helpers for secondary "Browse all" (`/shortlist/all`) and retire grid-first default. |
| `components/property/ProjectDetailClient.tsx` | 1,365 | **DECOMPOSE / REFACTOR** | Split into typed consulting brief sections (`ProjectVerdict`, `ProjectFitWatchout`, `ProjectCostSection`, `ProjectLocalityReport`, `ProjectReraFacts`, `ProjectUnitsSection`, `ProjectTimeline`, `StickyAdvisorRail`). Reuse `GallerySlider`, `AmenityGrid`, `LocationSection`, `CostOfOwnershipPanel`, `BenchmarkBadge`, `TimelineSection`, `UnitConfigCard`. |
| `components/onboarding/UserIntentForm.tsx` | 955 | **REFACTOR** | Reuse state serialization, location fetching, phone normalization (`toIndianMobile`), and cloud sync (`stampIntent`, `schedulePicksPush`) inside the new `/start` conversational stepper (adding payment mode `loan`/`cash`, property types `flat`/`house`/`land`, income/EMI inputs, and work/family locations). |
| `components/conversion/*` (`CallbackRequestSheet`, `ConsultationCTA`, `LeadQualificationSheet`) | 586 total | **REFACTOR** | Keep `FreeBuyerBadge` and Vaul sheet patterns; evolve CTA copy & submission flow so authenticated buyers open/attach to a shared **Case** (Phase 5C) while unauthenticated visitors still create a qualified lead cleanly. |
| `components/layout/TopHeader.tsx`, `BottomNav.tsx`, `Footer.tsx`, `AppChrome.tsx` | 275+ | **REFACTOR** | Ship new consulting header (*How it works, Services, Locations, Tools, Guides, Advisors, "Start my decision profile"*) and 5-item mobile BottomNav (*Home, Shortlist, My Case, Advisor, Profile*) behind `consulting_shell`. Exclude `/advisor/*` from buyer `AppChrome` just like `/admin/*`. |
| `components/ui/*` (`Badge`, `Button`, `FadeIn`, `GuestGate`, `PageLoader`, `PageTransition`, `Skeleton`) | — | **KEEP + EXPAND** | Reuse existing primitives and add `Card`, `Sheet` (vaul), `Stepper`, `ProgressTimeline`, `Chip`, `ScoreRing`, `RangeBar`, `Stat`, `EmptyState`, `Avatar`, `DataSourceNote` matching `/design/DESIGN.md`. |
| `components/admin/*` (all 29 components, incl. `ActingAsSelector`, `Sidebar`, `CommandPalette`, `leads/*`, `ui/*`, forms) | — | **KEEP + EXTEND** | **Zero deletions.** Add new sidebar items (`Advisors`, `Case Oversight`, `Locality Intelligence`) under existing groups in `Sidebar.tsx` behind flags; reuse `components/admin/ui/*` (`DataTable`, `Drawer`, `FilterBar`, `Modal`, `PageHeader`, `StatusBadge`) for `/admin/advisors` and `/admin/cases`. Keep `ActingAsSelector` working seamlessly with `useAdvisors()`. |
| `components/ai/*`, `components/map/*`, `components/blogs/*`, `components/consent/*`, `components/analytics/*`, `components/pwa/*`, `components/trust/FreeBuyerBadge.tsx` | — | **KEEP + REFACTOR** | Keep all analytics, cookie consent, PWA, Leaflet map, and blog components. Add persistent "AI assistant — not legal or tax advice" disclaimer to `AIResponse` / `AskAIModal`. |
| `components/home/HomeStats.tsx`, `components/onboarding/PersonalizedWelcome.tsx` | — | **REPLACE / RETIRE** | Superseded once `consulting_shell` and `case_file` launch; delete only after flags are permanently on. |

---

### 3.3 `lib/`, `services/`, and `hooks/` Audit

| Module | Action | Notes & Reuse Plan |
|---|---|---|
| `lib/match-score.ts` | **KEEP + REFACTOR** | Pure deterministic weighted scorer (city, location, budget, pricePerSqft, BHK, timeline, propertyType, preferences + RERA/litigation quality multiplier). Zero commission inputs already. Refactor in Phase 3 to integrate **Locality Score** (with red-flag cap at 60), `flat`/`house`/`land` property types, commute anchor scores, and deterministic structured `whyFits` / `watchOuts` arrays. |
| `lib/weight-calculator.ts` | **KEEP + EXTEND** | Keep 1–5 personalized weight normalization; add goal-based locality weight config (`live_in` vs `invest`) in a single config module (`lib/locality-scoring.ts`) clearly flagged as a design proposal to validate. |
| `lib/cost-of-ownership.ts`, `lib/finance-calculations.ts`, `lib/price-benchmark.ts` | **KEEP + REUSE** | Already built and unit-tested (`tests/cost-of-ownership.test.ts`, `tests/price-benchmark.test.ts`). Reuse directly for `/tools`, Phase 2 Budget Result (loan range, EMI, FOIR green/amber/red readiness, total outlay), and Phase 4 Shortlist / Decision Room / Project Brief. |
| `lib/feature-flags.ts` | **EXTEND** | Currently only `SHOW_BUILDER_SCORE = false`. Expand in Phase 0 with the 8 consulting & advisor platform flags (env-overridable with safe boolean defaults). |
| `lib/admin-auth.ts`, `lib/admin-auth-edge.ts`, `lib/admin-audit.ts`, `lib/admin-audit-server.ts`, `lib/admin-fetch.ts`, `lib/audit.ts` | **KEEP** | Reused directly by `/api/admin/advisors/invite`, `/api/admin/advisors/[id]`, `/api/admin/cases/**`. |
| `lib/supabase-server.ts` | **KEEP** | Exports `createServerSupabaseClient`, `createAdminSupabaseClient`, `createStaticSupabaseClient` — matches Part 5 reference code. |
| `lib/supabase.ts` | **KEEP (ADAPT)** | Exports `createClient()` (not a singleton `supabase`). `hooks/useCaseMessages.ts` must call `createClient()`. |
| `lib/rate-limit.ts` | **KEEP + EXTEND** | Add `advisorInviteLimiter` (10/hr/session), `advisorAuthLimiter`, `caseMessageLimiter`, and `buyerProfileLimiter`. |
| `lib/account-deletion.ts` | **KEEP + EXTEND** | Extend in Phase 7 so DPDP account deletion covers `buyer_profiles`, `cases`, `case_events`, `case_messages`, `verification_summaries`, and any uploaded case documents in R2. |
| `lib/seo.ts`, `lib/http-headers-config.ts`, `lib/cache-control.ts`, `lib/cache-keys.ts`, `lib/cache-invalidation.ts`, `lib/motion.ts`, `lib/resend.ts`, `lib/posthog-events.ts`, `lib/url-state.ts`, `lib/intent-sync.ts`, `lib/cloud-sync.ts`, `lib/storage.ts` | **KEEP + EXTEND** | All production-hardened. Extend `lib/seo.ts` (static route lists), `lib/http-headers-config.ts` (add `/api/advisor/(.*)`, `/api/cases/(.*)` to `NO_STORE_SOURCES`), `lib/posthog-events.ts` (consulting funnel events), and `lib/resend.ts` (case/message/verification notifications). |
| `lib/prompts.ts`, `lib/ai-fallback.ts`, `lib/openai.ts` | **REFACTOR** | Update system prompts to strictly prohibit legal/tax advice and forbid modifying deterministic scores or numbers. |
| `lib/lead-*.ts` (8 files) | **KEEP** | Powers existing `/admin/leads` CRM and SLA logic; reuse SLA helpers for `/admin/cases` oversight where appropriate. |
| `services/projects.ts`, `services/blogs.ts`, `services/locations.ts`, `services/locality-pages.ts`, `services/leads.ts`, `services/slug-redirects.ts` | **KEEP + EXTEND** | Keep all caching & query shapes. Extend `services/locality-pages.ts` with `locality_metrics` + staleness status; add `services/cases.ts` and `services/advisors.ts`. |
| `services/fit-analysis.ts` | **REFACTOR** | Evolve `generateFitReasons` / `generateWeightedFitReasons` into deterministic structured `whyFits` (green, max 3) + `watchOuts` (amber, max 2) outputs. |
| `services/recommendations.ts` | **KEEP** | Keep pgvector embedding generator for profile save / AI context. |
| `hooks/*` (8 hooks) | **KEEP + ADD** | Keep `useAdvisors` (for `ActingAsSelector` and Admin), `useAdminCounts`, `useUrlState`, `useMediaQuery`, `useScrollHidden`, `useGuestMode`, `useDashboardMembership`, `useDashboardSelection`. Add `hooks/useCaseMessages.ts` (Phase 5B/5C) and `hooks/useBuyerProfile.ts` (Phase 2). |

---

### 3.4 `supabase/migrations/` Audit (37 existing migrations)

- **Core tables already in place:** `projects` + `projects_public` view, `builders`, `cities`, `localities`, `blogs`, `user_profiles`, `user_intents`, `user_intent_embeddings`, `saved_projects`, `rejected_projects`, `user_dashboard_picks`, `ai_chat_messages`, `leads`, `lead_activities`, `advisors` (named people, no login), `admin_audit_log`, `admin_settings`, `slug_redirects`, `project_daily_stats`.
- **Clean commission state:** `20261112140000_remove_revenue_commission.sql` already removed `commission_rate`, `commission_tier_threshold`, `commission_tier_rate`, and `commission_default`.
- **Deletion RPC in place:** `20261110120500_user_data_deletion.sql` (`delete_user_data`) anonymizes leads and deletes user-owned rows; will be extended additively in Phase 7.
- **No existing migrations will be modified.** All new schema changes ship as new timestamped additive files in `supabase/migrations/`.

---

## 4. Final Route Table

| Route | Status | Phase | SEO Classification (`lib/seo.ts`) | Reused Components & Modules |
|---|---|---|---|---|
| `/` | **Rebuilt** | 1 | Public (sitemap) | `app/globals.css` tokens, `components/ui/*`, `FreeBuyerBadge`, `lib/motion.ts` |
| `/how-it-works` | **New** | 1 | `PUBLIC_STATIC_PATHS` | `SectionContainer`, `ProgressTimeline`, `Card`, `Button` |
| `/services` | **New** | 1 | `PUBLIC_STATIC_PATHS` | `SectionContainer`, `Card`, `FreeBuyerBadge` |
| `/trust` | **New** | 1 | `PUBLIC_STATIC_PATHS` | `SectionContainer`, `FreeBuyerBadge`, `DataSourceNote` |
| `/tools` | **New** | 1 | `PUBLIC_STATIC_PATHS` | `lib/finance-calculations.ts`, `lib/cost-of-ownership.ts`, `CostOfOwnershipPanel` |
| `/guides` + `/guides/[slug]` | **New / Alias** | 1 | `PUBLIC_STATIC_PATHS` + DB | `services/blogs.ts`, `BlogListClient`, `ShareButtons` (keep `/blogs` live for SEO continuity) |
| `/advisors` | **New** | 1 / 5A | `PUBLIC_STATIC_PATHS` | Reads `advisors_public` view (mock behind flag until Phase 5A), `AdvisorCard` |
| `/locations/[city]/[locality]` | **Rebuilt** | 3 | Dynamic (sitemap if indexable) | `services/locality-pages.ts`, `ScoreRing`, `RangeBar`, `DataSourceNote`, `lib/locality.ts` |
| `/start` | **New** | 2 | `PRIVATE_PATHS` (or `NOINDEX_PATHS`) | `UserIntentForm` logic, `lib/url-state.ts`, `lib/intent-sync.ts`, `lib/cloud-sync.ts`, `lib/cost-of-ownership.ts`, `Stepper` |
| `/shortlist` | **New** | 4 | `PRIVATE_PATHS` / `NOINDEX_PATHS` | `lib/match-score.ts`, `lib/price-benchmark.ts`, `services/fit-analysis.ts`, `ScoreRing`, `BenchmarkBadge`, `CompareBar`, `ConsultationCTA` |
| `/shortlist/all` | **New (Secondary)** | 4 | `NOINDEX_PATHS` | Extracted search/filter modules from `ExploreClient.tsx`, `MapView`, `projectsCache` |
| `/decision-room` | **New** | 4 | `NOINDEX_PATHS` | `lib/match-score.ts`, `lib/cost-of-ownership.ts`, `ShareComparisonButton`, `ScoreRing`, `RangeBar`, `AdvisorCard` |
| `/projects/[slug]` | **Rebuilt** | 4 | Dynamic (sitemap + `proxy.ts` 308/404) | Decomposed `ProjectDetailClient` sections + `GallerySlider`, `LocationSection`, `AmenityGrid`, `CostOfOwnershipPanel`, `BenchmarkBadge`, `TimelineSection`, `UnitConfigCard` |
| `/case` | **New** | 5C / 6 | `PRIVATE_PATHS` (auth required) | `ProgressTimeline`, `AdvisorCard`, `hooks/useCaseMessages.ts`, `CallbackRequestSheet`, `LeadQualificationSheet`, `AIResponse` |
| `/case/verification/[projectId]` | **New** | 6 | `PRIVATE_PATHS` (auth required) | Verification gate UI, `StatusPill`, `DataSourceNote`, server-enforced booking gate |
| `/explore` | **Redirected (301)** | 4 | Remove from `PUBLIC_STATIC_PATHS` on flip | 301 -> `/shortlist` (after `shortlist` flag is live) |
| `/compare` | **Redirected (301)** | 4 | Remove from `PUBLIC_STATIC_PATHS` on flip | 301 -> `/decision-room` (after `decision_room` flag is live) |
| `/dashboard` | **Redirected (301)** | 5C | `PRIVATE_PATHS` | 301 -> `/case` (after `case_file` flag is live) |
| `/onboarding` | **Redirected (301)** | 2 | `PRIVATE_PATHS` | 301 -> `/start` (after `decision_profile` flag is live) |
| `/advisor/login`, `/advisor/accept-invite` | **New** | 5B | `PRIVATE_PATHS` (`noindex, nofollow`) | Supabase Auth password + TOTP enrolment (`proxy.ts` noindex + optional `ADVISOR_HOST` rewrite) |
| `/advisor` (Today), `/advisor/cases`, `/advisor/cases/[id]`, `/advisor/messages`, `/advisor/verification`, `/advisor/locality`, `/advisor/availability`, `/advisor/profile` | **New** | 5B / 6 | `PRIVATE_PATHS` (`noindex, nofollow`) | `lib/advisor-auth.ts` (`requireAdvisor`, `requireStaffRole`), `hooks/useCaseMessages.ts`, `components/advisor/*`, `ScoreRing`, `DataSourceNote` |
| `/admin/advisors` | **New (Additive)** | 5A | `PRIVATE_PATHS` | `components/admin/ui/*` (`DataTable`, `Drawer`, `PageHeader`, `StatusBadge`), `lib/admin-fetch.ts`, `/api/admin/advisors/invite` |
| `/admin/cases` | **New (Additive)** | 5B | `PRIVATE_PATHS` | `lib/advisor-assignment.ts` (`rankAdvisors`), `components/admin/ui/*`, `/api/admin/cases/[id]/assign` |
| `/admin/localities` (or extension of `LocationLibraryManager`) | **New / Extended (Additive)** | 3 / 5B | `PRIVATE_PATHS` | Extends `LocationLibraryManager.tsx` with mandatory `source` & `updated_at` fields + stale-data review queue |
| **All existing `/admin/*` routes** (`/admin`, `/admin/leads`, `/admin/team`, `/admin/projects/**`, `/admin/builders/**`, `/admin/blogs/**`, `/admin/users/**`, `/admin/contact`, `/admin/activity`) | **Kept** | All | `PRIVATE_PATHS` | 100% preserved; `ActingAsSelector` and lead history remain intact |
| `/about`, `/faq`, `/contact`, `/blogs/**`, `/saved`, `/profile/**`, `/auth/**`, `/privacy-policy`, `/terms-and-conditions`, `/cookies`, `/offline` | **Kept / Copy-refreshed** | 1 / 7 | Existing classifications | Existing pages preserved with updated consulting copy & DPDP updates |

> **Zero destructive deletions** are scheduled before replacement flags are permanently flipped and verified in production.

---

## 5. Proposed Data Model Additions & Codebase `ADAPT` Notes

### 5.1 Planned Additive Migrations (`supabase/migrations/`)

1. **Phase 2 — `YYYYMMDDHHMMSS_buyer_profiles.sql`**
   - `buyer_profiles` (`user_id` PK/unique FK `auth.users`, `goal`, `property_type` (`flat`/`house`/`land`), `city`, `payment_mode` (`loan`/`cash`), `budget_min`, `budget_max`, `monthly_income`, `existing_emis`, `down_payment`, `family_needs text[]`, `work_location jsonb`, `family_location jsonb`, `readiness_band`, `current_step`, `completed_at`, `updated_at`).
   - RLS enabled: owner-only `SELECT`/`INSERT`/`UPDATE` (`user_id = auth.uid()`).

2. **Phase 3 — `YYYYMMDDHHMMSS_locality_intelligence.sql`**
   - `locality_metrics` (`id`, `locality_id` FK `localities(id)`, `indicator_key` (7 indicators), `score` 0–100, `value_label`, `source` **NOT NULL**, `updated_at` **NOT NULL**, `stale_after_days` default 90).
   - `locality_outlooks` (`locality_id` unique FK, `low_pct`, `base_pct`, `high_pct`, `horizon_years`, `assumptions` **NOT NULL**, `source` **NOT NULL**, `updated_at` **NOT NULL**).
   - `locality_risk_flags` (`id`, `locality_id` FK, `category` in `development_plan`/`zoning`/`reservation`/`flood`/`dispute`, `severity` in `green`/`amber`/`red`, `summary`, `source` **NOT NULL**, `updated_at` **NOT NULL**).
   - `locality_stale_reports` (`id`, `locality_id`, `reported_by_advisor_id`, `note`, `status` in `open`/`resolved`, `created_at`, `resolved_at`) — admin review queue for Phase 5B.
   - RLS: public `SELECT` on metrics/outlooks/risk flags; service-role writes only; advisor `INSERT`/`SELECT` on `locality_stale_reports`.

3. **Phase 5A — `YYYYMMDDHHMMSS_advisor_platform.sql`** (Baseline from Part 5.1)
   - Extends `advisors` with `user_id`, `staff_role`, `languages`, `cities`, `specialisations`, `budget_min`, `budget_max`, `max_active_cases`, `bio`, `photo_url`, `working_hours`, `invited_at`, `onboarded_at`.
   - Adds helper functions `public.current_advisor_id()` and `public.current_staff_role()` (`SECURITY DEFINER`, `set search_path = public`).
   - Creates `public.advisors_public` view (PII-free) granted to `anon, authenticated`.
   - Creates RLS-enforced tables: `cases` (with optional `source_lead_id uuid references leads(id) on delete set null` to convert leads without losing history), `case_events`, `case_messages` (added to `supabase_realtime`), `advisor_private_notes`, `verification_summaries`.
   - Column-level `GRANT UPDATE (stage, summary, accepted_at, updated_at) ON cases TO authenticated`.

4. **Phase 5C / 6 — `YYYYMMDDHHMMSS_case_workflows.sql`**
   - `case_documents` (metadata + R2 key, owner/advisor RLS, audit logged), `case_visits`, `case_negotiations` (target vs quoted vs benchmark), `case_tracking_milestones` & `case_snagging_items` (by `flat`/`house`/`land`).

5. **Phase 7 — `YYYYMMDDHHMMSS_dpdp_delete_extension.sql`**
   - Extends `delete_user_data(target_user_id)` RPC to delete/anonymize `buyer_profiles`, `cases` (and cascading `case_events`, `case_messages`, `advisor_private_notes`, `verification_summaries`, `case_documents`, `case_visits`, `case_negotiations`).

### 5.2 Confirmed Codebase `ADAPT` Items (Part 5 Reference vs Repo Reality)

| Reference Item | Repo Reality Discovered in Audit | Required Adaptation |
|---|---|---|
| `lib/supabase.ts` (`supabase` export in Part 5.7) | Exports `createClient()` factory function, not a singleton `supabase`. | Call `const supabase = useMemo(() => createClient(), [])` inside `hooks/useCaseMessages.ts`. |
| `NEXT_PUBLIC_SITE_URL` (Part 5.3) | Repo uses `NEXT_PUBLIC_APP_URL` across `lib/seo.ts`, `app/sitemap.ts`, `app/llms.txt/route.ts`. | Resolve invite redirect URL via `process.env.NEXT_PUBLIC_ADVISOR_URL ?? process.env.NEXT_PUBLIC_APP_URL`. |
| `logAdminAction` (Part 5.3) | Verified in `app/api/admin/advisors/route.ts`: `logAdminAction(req, { action, entityType, entityId, summary, meta, diff })`. | Use exact shape (`action: 'advisor.invited'`, `entityType: 'advisor'`, `entityId: advisor.id`, no PII in `console.*`). |
| `advisors` email `upsert({ onConflict: 'email' })` (Part 5.3) | Expression unique index `on advisors (lower(email))` cannot be targeted by PostgREST `onConflict: 'email'`. | Query case-insensitively (`ilike`) first, then `insert` or `update` (or add a normalized `email_lower` generated column with a plain unique constraint). |
| `next.config.ts` CSP `connect-src` | Currently allows `NEXT_PUBLIC_SUPABASE_URL` (`https://`), not `wss://`. | Add `wss://*.supabase.co` (derived from `NEXT_PUBLIC_SUPABASE_URL`) in Phase 5B/5C so Supabase Realtime WebSockets connect cleanly. |
| `proxy.ts` matcher & cookie refresh | Matcher currently covers `/`, `/dashboard/:path*`, `/profile/:path*`, `/saved/:path*`, `/admin/:path*`, `/projects/:path*`, `/blogs/:path*`. | Extend matcher with `/advisor/:path*`, `/case/:path*`, `/start/:path*`; merge `advisorRoutingAndHeaders` with Supabase SSR cookie refresh so advisor sessions refresh cleanly and `/advisor/*` always receives `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`. |
| `lib/http-headers-config.ts` | Explicitly lists `NO_STORE_SOURCES` for private API routes. | Add `/api/advisor/(.*)`, `/api/cases/(.*)`, `/api/buyer-profile/(.*)` to `NO_STORE_SOURCES`. |
| `lib/seo.ts` | Enforced strictly by `tests/seo-route-coverage.test.ts`. | Register every new static route in `PUBLIC_STATIC_PATHS`, `PRIVATE_PATHS`, or `NOINDEX_PATHS` in the same PR that adds its `page.tsx`. |

---

## 6. Feature Flags Proposal (`lib/feature-flags.ts`)

Add the 8 new consulting/advisor flags alongside the existing `SHOW_BUILDER_SCORE = false`, all defaulting to `false` until each phase is verified and flipped in order:

```ts
export const SHOW_BUILDER_SCORE = false

const envFlag = (name: string, fallback = false): boolean => {
  const value = process.env[name]
  if (value === 'true') return true
  if (value === 'false') return false
  return fallback
}

export const FLAGS = {
  consulting_shell: envFlag('NEXT_PUBLIC_FLAG_CONSULTING_SHELL', false),
  decision_profile: envFlag('NEXT_PUBLIC_FLAG_DECISION_PROFILE', false),
  shortlist: envFlag('NEXT_PUBLIC_FLAG_SHORTLIST', false),
  decision_room: envFlag('NEXT_PUBLIC_FLAG_DECISION_ROOM', false),
  case_file: envFlag('NEXT_PUBLIC_FLAG_CASE_FILE', false),
  advisor_platform: envFlag('NEXT_PUBLIC_FLAG_ADVISOR_PLATFORM', false),
  verification: envFlag('NEXT_PUBLIC_FLAG_VERIFICATION', false),
  tracking: envFlag('NEXT_PUBLIC_FLAG_TRACKING', false),
} as const
```

---

## 7. Phased Rollout & Open Decisions

| Phase | Branch | Core Deliverable |
|---|---|---|
| **Phase 0** | `chore/phase-0-foundation-flags` | Commit `design/`, `AGENTS.md`, `.cursor/rules/propcinity.mdc`, `docs/consulting-revamp.md`, `lib/feature-flags.ts` flags + unit test. |
| **Phase 1** | `feat/phase-1-consulting-shell` | UI primitives in `components/ui`, new public shell & mobile nav, Home, `/how-it-works`, `/services`, `/trust`, `/tools`, `/guides`, `/advisors`, updated copy/`llms.txt`/`sitemap.ts`. |
| **Phase 2** | `feat/phase-2-decision-profile` | `/start` conversational stepper, `buyer_profiles` migration, Budget Result readiness screen + unit tests. |
| **Phase 3** | `feat/phase-3-locality-engine` | `locality_metrics` + outlooks + risk flags migrations, 7-indicator locality engine (red-flag cap at 60), deterministic fit/watch-out engine, additive Admin Locality CMS freshness UI. |
| **Phase 4** | `feat/phase-4-shortlist-decision-room` | `/shortlist` (+ `/shortlist/all`), `/decision-room`, decomposed `/projects/[slug]`, 301s for `/explore` & `/compare`, e2e smoke test. |
| **Phase 5A** | `feat/phase-5a-admin-advisors` | `advisor_platform` migration, `/admin/advisors` + invite/resend/edit/deactivate APIs (with audit log, rate limit, role-claim rollback, open-case check), existing Admin preserved. |
| **Phase 5B** | `feat/phase-5b-advisor-workspace` | `/advisor` workspace (login, accept-invite + TOTP, Today, Cases, 3-col Case File, Messages, Locality Brief + stale flag), `rankAdvisors`, `/admin/cases` oversight, Lead -> Case conversion, 2-advisor RLS isolation test. |
| **Phase 5C** | `feat/phase-5c-buyer-case-chat` | `/case` shared case file, realtime chat (`useCaseMessages`), AI assistant with legal/tax disclaimer + human handoff, Resend notifications, 301 `/dashboard` -> `/case`. |
| **Phase 6** | `feat/phase-6-verification-tracking` | Advocate-only verification sign-off, red-flag acknowledgement, server-enforced booking gate, negotiation tracker, snagging checklist, document vault, tracking/after-sale hub. |
| **Phase 7** | `feat/phase-7-hardening-launch` | Full Playwright e2e, Lighthouse perf/a11y pass, PostHog funnel events, DPDP Act 2023 policy & `delete_user_data` extension, README & `.env.example`, flag-flip runbook. |

### Open Decisions Needed Before Phase 3 & Phase 6
1. **Locality data sources & licences** (defaulting to admin-entered values with mandatory `source` and `updated_at` in Phase 3).
2. **Locality score weights** (`live_in` vs `invest`) — ships in one config file as a proposal to validate with buyers/advisors.
3. **Licensed advocates onboarding** as `legal_reviewer` users before Phase 6.
4. **MahaRERA agent registration & category** confirmed with counsel before live transactions.
5. **Advisor URL at launch:** `/advisor` path vs `advisor.<domain>` subdomain (`ADVISOR_HOST`).

---

*Awaiting your approval of this audit and blueprint before implementing Phase 0 flags and Phase 1.*
