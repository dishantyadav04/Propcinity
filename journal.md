# Propcinity - Development Journal

**Project:** Propcinity — Real Estate Decision Intelligence Platform for Pune
**Started:** 20 April 2026
**Last Updated:** 18 November 2026
**Total Commits:** 334
**Duration:** ~5 months of active development

---

## What Is Propcinity?

Propcinity is a **real estate decision intelligence platform** built for the Pune market. The core thesis: *we don't show more properties — we help you choose the right one*. It uses AI-driven matching, user intent scoring, and a comprehensive admin CMS to help homebuyers discover and compare projects that fit their specific needs.

---

## High-Level Intent: What Was I Trying To Build?

I was building a **full-stack real estate platform** that could:

1. **Capture buyer intent** — A multi-step onboarding flow where users specify their budget, location preferences, BHK requirements, and lifestyle priorities.
2. **Intelligently match projects** — An AI-powered scoring engine that ranks properties against user intent using embeddings and weighted criteria.
3. **Provide an admin CMS** — A comprehensive admin dashboard for managing projects, builders, leads, amenities, locations, and site configuration.
4. **Offer an AI chat assistant** — A conversational interface where users can ask about properties, backed by RERA data and project information.
5. **Enable property comparison** — Side-by-side project comparison with match scores, unit configurations, and interactive galleries.
6. **Track analytics and conversions** — PostHog analytics, Google Analytics, Sentry error tracking, and lead qualification workflows.

---

## Development Phases

### Phase 1: Foundation & First Version (20-23 April 2026)

**What I was trying to do:** Set up the project skeleton, establish the tech stack, and get a basic working version.

- Created the first version of Propcinity (originally considered "PropIQ")
- Scaffolded the Next.js project with Supabase integration
- Added PostHog lead tracking from day one
- Built the initial landing page with responsive design and motion animations
- Established the backend API foundation
- Fixed admin auth flow and lead qualification data alignment

**Key decisions:**
- Chose Next.js 16 (App Router, Turbopack) for the framework
- Supabase for database (Postgres + RLS + pgvector for embeddings)
- Cloudflare R2 for file storage
- Custom HMAC+TOTP admin auth (separate from Supabase Auth)

---

### Phase 2: Admin Dashboard & Location Intelligence (24-28 April 2026)

**What I was trying to do:** Build the admin side of the platform and integrate real-world location data.

- Implemented admin dashboard with sidebar navigation, leads management, and settings
- Built Overpass API client to fetch and classify nearby location data (schools, hospitals, malls, etc.)
- Implemented user onboarding flow with multi-step registration and project preference selection
- Added location section and nearby places list components to project detail page
- Built project comparison module and explore page
- Rebranded from "PropIQ" to "Propfinity" (later "Propcinity")
- Added user preference, privacy settings, and profile/dashboard navigation

**Key decisions:**
- Overpass API for real-time nearby amenity data
- Multi-step onboarding form to capture structured buyer intent
- Project comparison as a core feature from the start

---

### Phase 3: AI Matching Engine & Dashboard (29 April - 2 May 2026)

**What I was trying to do:** Build the intelligent property matching system — the core differentiator.

- Implemented AI-powered dashboard and explore pages with property matching logic
- Built multi-step user onboarding intent form with project discovery dashboard
- Created AI-powered project recommendation dashboard and matching engine
- Implemented onboarding-matcher logic for user profile matching
- Built dashboard and explore pages with AI-driven property ranking and selection management
- Developed onboarding intent matching logic and dashboard interface

**Key decisions:**
- Two-pass matching algorithm (intent embedding → weighted scoring)
- Client-side ranking with persistence logic
- Match scores displayed prominently on project cards

---

### Phase 4: Property Management System (6-7 May 2026)

**What I was trying to do:** Build a comprehensive property management system for admins.

- Implemented comprehensive property management including admin dashboard, project details pages, unit configurations
- Added AI-assisted inquiry integration
- Established "Version1" milestone

---

### Phase 5: Conversion & Notifications (15 May 2026)

**What I was trying to do:** Build lead qualification and notification pipelines.

- Added conversion components and lead qualification logic
- Integrated Resend for email notifications
- Built the pipeline from visitor → lead → qualified lead → inquiry

---

### Phase 6: Database Schema & Authentication (26 May - 12 June 2026)

**What I was trying to do:** Establish a solid data layer and proper authentication system.

- Implemented core database schema with Supabase migrations
- Built admin authentication middleware with TOTP support
- Created comprehensive admin dashboard for managing leads, builders, projects, and site configurations
- Implemented Supabase Auth with OAuth, email verification, and protected routes
- Built password recovery flow
- Added admin amenity library management API endpoints
- Implemented cookie consent provider and self-verifying admin session auth utilities
- Added PostHog analytics integration with consent-aware tracking
- Installed Sentry error monitoring
- Built blog content management system
- Added responsive Footer component with navigation and legal links
- Installed Vercel Speed Insights and Web Analytics

**Key decisions:**
- Custom admin auth (password + TOTP) separate from user auth
- Supabase RLS policies for data security
- Consent-aware analytics (PostHog respects cookie consent)
- Sentry for production error tracking

---

### Phase 7: AI Chat Interface (30 August - 1 September 2026)

**What I was trying to do:** Build a conversational AI assistant for property queries.

- Implemented AI chat interface with guest-gating and local storage persistence
- Added session-based daily usage limits
- Built RERA-backed query handling
- Created guest access lock screen
- Implemented page transition handlers
- Added AppChrome component for conditional layout rendering
- Multiple iterations on caching strategy (localStorage → persistent → back to localStorage)

**Key decisions:**
- Guest users get limited free queries
- Local storage for chat history (privacy-first approach)
- RERA data backing for regulatory queries
- Session-based rate limiting

---

### Phase 8: PWA & Infrastructure (1-4 September 2026)

**What I was trying to do:** Make the platform installable and production-ready.

- Integrated Serwist PWA support with custom icon generation
- Implemented Progressive Web App with install prompts and offline fallback
- Added Upstash Redis integration for rate limiting
- Configured image optimization settings
- Implemented health check endpoint
- Added sticky navigation components to project details and admin forms
- Implemented sticky section navigation with scroll-spy synchronization

**Key decisions:**
- Serwist for PWA (over Workbox)
- Upstash Redis for edge-compatible rate limiting
- Sticky nav for better UX on long project pages

---

### Phase 9: UI Polish & Design System (5-8 September 2026)

**What I was trying to do:** Refine the UI, establish design tokens, and polish the admin experience.

- Initialized global CSS with design system variables, utility classes, and mobile input optimizations
- Implemented project creation and management form with dynamic location handling
- Added AmenityLibraryManager component for tag-based amenity management with emoji support
- Initialized root layout with metadata, SEO schema, and tracking providers
- Implemented project and unit configuration management forms for admin dashboard

---

### Phase 10: Matching Algorithm Refinement (11 September 2026)

**What I was trying to do:** Improve the matching engine with better scoring and intent-based ranking.

- Implemented project matching and ranking logic based on user intent scoring
- Built project matching engine with intent-based scoring and dashboard integration
- Reworked the match-score algorithm for better accuracy

---

### Phase 11: Final Fixes & Analytics (13 September 2026)

**What I was trying to do:** Fix bugs and complete analytics integration.

- Fixed parking and supermart amenity display issues
- Resolved supermart classification bug
- Integrated Google Tag Manager
- Added Google Analytics

---

### Phase 12: AI Chat Fix & Model Update (19 September 2026)

**What I was trying to do:** Fix the AI chat page (always returning canned responses) and update the AI model.

- Upgraded AI model from gpt-4o/gpt-4o-mini to gpt-5.6-luna — reverted back to gpt-4o/gpt-4o-mini when discovered it was not a real OpenAI model
- Fixed AI chat scroll issue — removed `justify-end` and `mt-auto` from scroll container to restore proper overflow scrolling
- Fixed the core `/ai-chat` bug: general Q&A was silently failing because the page sent a dummy all-zero UUID as `projectId`, which the API rejected with a 404 that the frontend swallowed
- Made `projectId` optional in `/api/ai/ask` — when absent, uses a new general-purpose system prompt instead of requiring project data
- Added `buildGeneralSystemPrompt()` to `lib/prompts.ts` for general Pune real estate Q&A without project context
- Wrapped POST handler in `try/catch` with descriptive error logging
- Made Redis calls (`incrementUserChatCount`, `getUserChatCount`) resilient with individual try/catch blocks
- Wrapped `checkRateLimit` and `supabase.auth.getUser()` in try/catch to prevent silent crashes
- Surfaced real API error messages in the chat UI instead of generic fallback strings
- Stripped `userContext` from the chat request after discovering `userIntent.budget.max = Infinity` (from `isOpenMax: true`) serializes to `null` in JSON, failing Zod validation — this was the root cause of repeated "Invalid request" errors
- Added development journal documenting the full 5-month build history
- **Current HEAD:** `ce42e44` (working AI chat)

---

### Phase 13: Talk to Expert, AI Personalization & Onboarding Gate (20 September 2026)

**What I was trying to do:** Fix the broken "Talk to Expert" button, make the AI chat recommend real projects, and restrict AI access to onboarded users.

**Problem 1 — "Talk to Expert" button was dead:**
The "Talk to a Pune Expert" button on the AI chat daily-limit banner was an `<a href="tel:+919999999999">` link that opened the phone dialer — useless on desktop and not a proper lead capture flow.

- Created `CallbackRequestSheet` component (`components/conversion/CallbackRequestSheet.tsx`) — a two-step drawer form matching the project page's `LeadQualificationSheet` design (name, phone, preferred time → timeline, budget, finance, purpose)
- Created `POST /api/leads/callback` endpoint (`app/api/leads/callback/route.ts`) — accepts general callback requests without requiring a specific `projectId`. Saves as a lead with `project_id: null` and `trigger_source: 'ai_chat_callback'`. Includes find-or-duplicate check, intent scoring, buyer confirmation email, and ops alert email
- Updated the AI chat page to import `CallbackRequestSheet` and wire the "Talk to a Pune Expert" button to open the drawer instead of a dead tel: link
- These callback leads now appear in the admin leads panel under "Active Consultations" with "No project yet — General Property Consultation"

**Problem 2 — AI wouldn't answer property listing questions:**
When users asked "Give me list of properties from Hinjewadi", the bot replied "I can't provide specific property listings" because the system prompt explicitly forbade it.

- Updated `buildGeneralSystemPrompt()` in `lib/prompts.ts` to accept an optional `nearbyProjects` parameter — when project data is provided, the AI recommends specific projects with names, prices, locations, and highlights
- Added `getProjectsByLocation()` to `services/projects.ts` — queries `projects_public` by location with ILIKE matching, returns up to 10 published projects with unit configs
- Updated `POST /api/ai/ask` handler to scan the user's question for location keywords (hinjewadi, kharadi, wakad, baner, etc.), fetch matching projects via `getProjectsByLocation()`, and inject them into the system prompt as available project data
- The AI now gives specific, actionable recommendations: "In Hinjewadi, I found these projects: Westgate (₹65L–₹95L, 2BHK/3BHK, RERA registered...)"

**Problem 3 — Cross-device chat sync UX:**
The existing server-side persistence (`ai_chat_messages` table) already worked for logged-in users, but the loading order caused a flash of stale localStorage data before server sync completed.

- Added `isSyncing` state to the AI chat page for clearer loading UX during background server sync

**Problem 4 — AI chat accessible without onboarding:**
The `useGuestMode` hook only checked `supabase.auth.getUser()` — any authenticated user was treated as non-guest, even if they hadn't completed onboarding. This meant users could access the AI chat without providing budget, location, or BHK preferences, getting generic useless answers.

- Updated `useGuestMode` hook to query `user_profiles.onboarding_complete` from Supabase. Authenticated users without completed onboarding are now treated as guests
- Added `isOnboardingPending` return value to distinguish "not logged in" from "logged in but no onboarding"
- Updated `GuestLockScreen` to show two variants: sign up/sign in for non-logged-in users, "Complete Onboarding" button for authenticated users without onboarding
- AI chat now sends the user's onboarding data (city, budget, BHK) as `userContext` to the API, enabling personalized answers like "Based on your ₹80L budget and interest in Hinjewadi..."

**Files changed:**
- `app/api/leads/callback/route.ts` — new general callback API
- `components/conversion/CallbackRequestSheet.tsx` — new callback drawer component
- `app/ai-chat/page.tsx` — callback sheet, onboarding gate, userContext for AI
- `app/api/ai/ask/route.ts` — location keyword scanning + project search
- `hooks/useGuestMode.ts` — onboarding_complete DB check
- `lib/prompts.ts` — updated system prompt for project recommendations
- `services/projects.ts` — new getProjectsByLocation() function
- `next-env.d.ts` — auto-generated Next.js path update

**Commits:** `1363fb5` (feat), `5e15378` (chore)

---

### Phase 14: Hydration Mismatch Fix in useGuestMode (10 October 2026)

**What I was trying to do:** Eliminate the React hydration mismatch caused by reading `localStorage` during the first render, and re-verify GTM was installed.

**Problem — hydration mismatch from localStorage in the useState initializer:**
`useGuestMode` read `localStorage.onboarding_complete` inside the `useState` initializer. On the server `window` is undefined (returns `null`), but on the first client render the value could be `true`/`false`. That divergence broke hydration in `TopHeader`, `BottomNav`, and `app/dashboard/page.tsx` whenever `onboarding_complete === false`.

**Fix — `useSyncExternalStore`:**
- Replaced the lazy `useState` initializer with `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)`.
- Added a `StoredFlag` type (`'done' | 'pending' | 'none'`). `getServerSnapshot()` always returns `'none'` — matching what the server renders — while `getSnapshot()` reads `localStorage` and is only consulted after hydration, triggering a second render.
- Renamed the state umbrella concept to `verified` (the result of the Supabase check). `isGuest = verified ?? fromStorage`, where `fromStorage` derives from the store flag.
- Subscribed to the cross-tab `storage` event so the hook stays in sync if the key changes elsewhere.
- `isOnboardingPending` now reads the already-derived `flag` instead of calling `storage.get()` during render (which also removed the direct localStorage read that affected `/ai-chat`).

**GTM re-verification:** Confirmed Google Tag Manager (`GTM-TGV9SXQR`) and Google Analytics 4 (`G-M9DYCV2WQ0`) were wired into `app/layout.tsx` at the time. The later migration to `@next/third-parties` and GA4 consolidation is documented in Phase 15.

**Files changed:**
- `hooks/useGuestMode.ts` — `useSyncExternalStore` rewrite; return shape unchanged so no consumer edits were needed

**Verification:** `npx tsc --noEmit` passes clean.

---

### Phase 15: GTM Migration to @next/third-parties & GA4 Consolidation (10 October 2026)

**What I was trying to do:** Replace the hand-rolled GTM snippet with the official Next.js `@next/third-parties` component, then remove the duplicate direct GA4 scripts once the GTM container could own GA4 tracking.

- Installed `@next/third-parties` (package.json + lockfile)
- Replaced the manual `beforeInteractive` GTM inline script in `app/layout.tsx` with `<GoogleTagManager gtmId="GTM-TGV9SXQR" />`; kept the `<noscript>` iframe fallback
- Reasoning on placement: the component uses `next/script` (`afterInteractive`), so GTM scripts are injected on the client after hydration — they do NOT appear in View Source (only a `<link rel="preload">`); verify via DevTools Network/Elements instead
- Kept the direct GA4 scripts (`gtag/js` + `ga4-config`) initially to avoid losing analytics until the container had a published GA4 tag
- Verified locally against the production build using headless Edge + a CDP probe: `gtm.js?id=GTM-TGV9SXQR` returns HTTP 200, `window.google_tag_manager['GTM-TGV9SXQR']` exists, `dataLayer` emits `gtm.js` / `gtm.dom` / `gtm.load`, and there are no CSP violations
- After confirming the container has a published GA4 Configuration/Google tag for `G-M9DYCV2WQ0`, removed the two direct GA4 `<Script>` blocks plus the now-unused `next/script` import and empty `<head>` — prevents double-counting (GA4 firing twice)
- Post-deploy caveats: add a **History Change** trigger to the container's page-view tag so SPA route changes register (GTM only fires on initial load otherwise)

**Files changed:**
- `package.json`, `package-lock.json` — added `@next/third-parties`
- `app/layout.tsx` — GTM via `@next/third-parties`, removed direct GA4 scripts

**Verification:** `npx tsc --noEmit` clean; `npm run build` succeeds; built HTML confirms `GTM-TGV9SXQR` present with no `gtag/js` or `ga4-config` remaining.

---

### Phase 16: Re-add Google Analytics Tag via @next/third-parties (11 October 2026)

**What I was trying to do:** Install the Google tag (`G-M9DYCV2WQ0`) the client provided, ensuring it appears on every page.

- Added `<GoogleAnalytics gaId="G-M9DYCV2WQ0" />` from `@next/third-parties/google` to `app/layout.tsx`, immediately after the existing `<GoogleTagManager gtmId="GTM-TGV9SXQR" />`
- Placed in the App Router root layout so it is injected on every route; only one Google tag instance added
- `@next/third-parties` was already a dependency from Phase 15, so the component renders the exact `gtag.js` snippet (`gtag/js?id=...` + `gtag('config', ...)`) with no manual `<head>` edits or duplicate loads

**Double-counting caveat:** Phase 15 removed the direct GA4 scripts on the assumption the GTM container owns a published GA4 tag for `G-M9DYCV2WQ0`. Re-adding a direct GA4 tag here means GA4 may fire **twice** if the container still has its own GA4 Configuration/Google tag. Resolve one of: (a) remove the GA4 tag from the GTM container, or (b) remove this direct `GoogleAnalytics` component.

**Files changed:**
- `app/layout.tsx` — added `GoogleAnalytics` import + component

**Verification:** `npm run typecheck` (`tsc --noEmit`) passes clean.

---

### Phase 17: BHK Match Score Always Zero (15 October 2026)

**What I was trying to do:** Fix the Match Breakdown showing `Bhk 0.0% (20%)` on projects that clearly offered the requested configuration (e.g. the Hinjewadi Everland card), silently dropping a 20% weighted criterion from every score.

**Problem — string mismatch between intent and unit config labels:**
Onboarding saves the BHK intent without spaces (`"3BHK"`), but admin-entered unit types contain spaces (`"3 BHK Apartment"` — the `UnitConfigForm` default). The matcher did a raw `includes()`: `"3 bhk apartment".includes("3bhk")` is `false`, so both the exact and adjacent checks failed and the BHK criterion scored 0. A secondary bug: `4BHK+` and `Studio` are valid onboarding options but were absent from `BHK_ORDER`, so `indexOf` returned `-1` and "adjacent" incorrectly resolved to `1bhk`.

**Fix — shared, regex-based matcher:**
- Added `bhkMatchLevel(unitTypes, wanted)` plus an exported `BhkMatchLevel` type to `lib/matched-units.ts`. It extracts the numeric BHK with `/(\d+(?:\.\d+)?)\s*bhk/` so it is format-agnostic (`"3BHK"`, `"3 BHK Apartment"`, `"3.5 BHK"`). `"4BHK+"` matches any BHK ≥ 4; `Studio` matches studio/`1 RK`. Returns `exact | adjacent | none`. Adjacent is any numeric BHK within ±1 — no more ordered-array lookups that miss unmapped options.
- Rewrote `scoreBHK` in `lib/match-score.ts` to delegate to the helper (behavior: exact → 100, adjacent → 50, none → 0).
- Updated the legacy `getMatchDetails` BHK block in the same file to use the helper for its weighted sum. Its `types` variable is retained because the location/propertyType blocks still consume it.
- Fixed two other raw-`includes` BHK checks: `getProjectsForIntent` in `services/projects.ts` and `hasExactBHK` in `app/dashboard/page.tsx`.
- Deliberately left `getMatchedUnitsForBhk` / `normalizeBhk` (already normalized) and `ExploreClient`'s BHK filter alone — the latter filters on a bare digit (`'1'`–`'4'`), not a BHK label, so the helper does not apply.
- Weights, `getEffectiveWeights`, and the breakdown UI were untouched.

**Files changed:**
- `lib/matched-units.ts` — new `bhkMatchLevel` + `BhkMatchLevel`
- `lib/match-score.ts` — `scoreBHK` and `getMatchDetails` BHK block delegate to the helper; removed two `BHK_ORDER` constants
- `services/projects.ts` — BHK filter uses exact-match helper
- `app/dashboard/page.tsx` — `hasExactBHK` uses the helper

**Verification:** `npx tsc --noEmit` passes clean; full `vitest` suite 37/37 passing. A temporary test covering all listed cases passed, then was removed: `["3BHK"]` vs `"3 BHK Apartment"` → exact; `["2BHK"]` vs `"3 BHK"` → adjacent; `["3BHK"]` vs `"3.5 BHK"` → adjacent; `["4BHK+"]` vs `"5 BHK"` → exact; `["Studio"]` vs `"1 BHK"` → none; `[]` → 50. Note: `npm run lint` is not runnable — no `lint` script exists, and `npx eslint` crashes on a pre-existing circular-structure error in `eslint.config.mjs` (`FlatCompat.extends`), unrelated to this change.

---

### Phase 18: Blog 500, Landing Copy & Dashboard ↔ Explorer Linking (23 October 2026)

**What I was trying to do:** A "Fix Pack v2" of four independent issues — the `/blogs/[slug]` 500, stale landing-page copy, and the dashboard/explorer/project-page mismatch that hid high-match projects. Plus tests for the new shared dashboard list.

**Problem 1 — blog detail pages returned "This page couldn't load" (500):**
Three causes were found in the code:
1. `getBlogBySlug` / `getRelatedBlogs` / `getPublishedBlogs` used `createServerSupabaseClient()`, which calls `cookies()`. They run inside `cached()` (Redis cache-aside with stale-while-revalidate); the background refresh runs outside the request scope, so `cookies()` throws — and concurrent requests shared that rejected promise through `inFlight`, so one 500'd. These are public reads, so a user-session client was wrong anyway.
2. `faq_jsonld` is free-form JSONB cast straight to `BlogFaqItem[]`. A string, object, or malformed item made `blog.faqJsonld.map(...)` throw during render.
3. `cached()` stored `null` ("not found") for the full TTL, so a freshly published post could 404 for minutes. `getRelatedBlogs` also ignored its error, and `.single()` + `view_count + 1` could throw/NaN.

**Fix:**
- Switched all three public blog reads to `createStaticSupabaseClient()` (cookie-free, anon key).
- Added `normalizeFaq()` — parses strings, rejects non-arrays, filters items with non-string/blank `question`/`answer`, returns `undefined` when empty.
- `getBlogBySlug`: `.single()` → `.maybeSingle()`, `view_count ?? 0` on increment; `getRelatedBlogs` logs and returns `[]` on error.
- `lib/server-cache.ts` `store()` now skips `null`/`undefined`, so "not found" is never cached.
- Blog page: `revalidate = 300`, `dynamicParams = true`, and `blog.tags?.length` guard.
- Added `supabase/migrations/20261023_blogs_drop_open_policy.sql` to drop the `"Service role full access"` policy, which had no `TO service_role` and therefore applied to the public anon key. Admin CRUD uses the service-role client (bypasses RLS), so the policy was unnecessary; the public-read policy stays.

**Problem 2 — landing copy referenced removed concepts:**
The hero said "AI recommendations. Trust scores." even though the product now shows Match % and `riskLabel`/trust scores were removed.

**Fix:** Hero subtext → "Match % scores built around your needs. RERA-verified projects. Expert advisors…"; the "We curate your matches" step → "Personal Match % scores…".

**Problem 3 — Dashboard and Explorer disagreed:**
The dashboard had two exclusive modes: `curatedIds` empty → auto-matched Top 10; `curatedIds` non-empty → **only** the manually added ids, so the 10 matches vanished. Explorer's `+` only checked `curatedIds`, so it couldn't mark auto-matched projects as already on the Dashboard. Combined with a permanent `rejectedProjectIds` list (never cleared on re-onboarding), a 95% match could stay hidden while older 73% picks showed.

**Fix — one shared source of truth:**
- New `lib/dashboard-list.ts`: `rankProjectsByIntent`, `getAutoMatchedIds`, `getDashboardIds` (auto Top 10 minus removed, plus manual extras, de-duped), and mutations `addToDashboard` / `removeFromDashboard` / `restoreRemovedMatches`, broadcasting a `curatedUpdated` event.
- New `hooks/useDashboardSelection.ts`: subscribes to the custom event, cross-tab `storage`, `focus`, and `visibilitychange`.
- New `hooks/useDashboardMembership.ts`: for single-project pages; reuses the shared `projects:all` cache and the same `getDashboardIds` rule.
- Dashboard now renders `autoIds + extraIds`; subtitle reports both counts; adds a "Restore N removed matches" link; removing an auto-matched project lets the next-best fill the slot.
- Explorer marks a project ✓ when it is anywhere on the Dashboard (auto or manual) and adds/removes via the shared helpers.
- Project detail page uses `useDashboardMembership`, so its "Add to Dashboard" button agrees with the other pages.
- Lead qualification sheet sends `dashboard.allIds`, so the sales team sees the same list the buyer sees.
- Onboarding clears `REJECTED_IDS` on save, so new preferences start from a clean slate.

**Files changed:**
- `services/blogs.ts`, `lib/server-cache.ts`, `app/blogs/[slug]/page.tsx` — blog 500 fixes
- `app/page.tsx` — hero copy
- **new** `lib/dashboard-list.ts`, `hooks/useDashboardSelection.ts`, `hooks/useDashboardMembership.ts`
- `app/dashboard/page.tsx`, `components/property/ExploreClient.tsx`, `components/property/ProjectDetailClient.tsx`, `components/conversion/LeadQualificationSheet.tsx`, `components/onboarding/UserIntentForm.tsx`
- **new** `supabase/migrations/20261023_blogs_drop_open_policy.sql`
- **new** `tests/dashboard-list.test.ts`

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing** (37 existing + 7 new dashboard-list tests); `npm run build` succeeds (only the pre-existing Sentry/`instrumentation.ts` Edge warnings). Operational follow-ups left for deploy: confirm the real blog error in Vercel/Sentry logs, purge `blogs:detail:*` / `blogs:list:*` Redis keys, and apply the blog policy migration.

---

### Phase 19: Blog Cover Cropping & Reference-Matched Favicon (24 October 2026)

**What I was trying to do:** Two independent polish fixes — stop blog cover images from being cropped (many carry baked-in text), and replace the favicon/touch icon with the client's supplied mark after the first bordered version missed the design.

**Problem 1 — covers were cropped:**
The detail hero forced every cover into a fixed `h-64 sm:h-80 lg:h-96` box with `object-cover`, so 1200×630 covers lost their edges; related-post thumbnails forced `h-32`; and the admin preview used a fixed `h-40` with `object-cover`, hiding from editors the crop readers would see.

**Fix:**
- Detail hero renders the cover at its natural aspect ratio inside a bordered, rounded card (`max-w-5xl`, `max-h-[70vh]`, `object-contain`) instead of a fixed-height full-bleed crop; removed the dark gradient overlay.
- Related-post thumbnails use `aspect-[1200/630]` + `object-cover object-center`, so they are consistently framed without arbitrary height.
- Admin `ImageUploadField` preview is `object-contain` with `max-h-64`, so editors see the whole image before saving.
- Field label → "Cover Image (1200×630 recommended)".

**Problem 2 — favicon didn't match the reference:**
The first pass rendered a rounded, bordered tile with a small centered "PC". The supplied mark is a full-bleed white square with no border/rounding and a much wider, larger "PC" (P orange, C near-black).

**Fix:**
- `app/icon.tsx` (32×32) and `app/apple-icon.tsx` (180×180) rebuilt: `#FFFFFF` full-bleed background, no border/radius, Syne ExtraBold 800 loaded as raw Google Fonts bytes (Satori cannot read `next/font` CSS — same loader pattern as `app/opengraph-image.tsx`).
- `P` = `#FF4500`, `C` = `#141414`; `fontSize 13.5` / `75` and `letterSpacing -1.2px` / `-4px`, so the mark spans ~97% of the width with a ~3% P↔C gap and ~28% cap height — matching the reference proportions.
- Deliberately avoided `transform: scaleX()`: Satori's transform origin shifted the mark right and collapsed the gap. Font size + tracking produced a centered, symmetric result.
- PWA manifest PNGs (`public/icon-*.png`, produced by `scripts/generate-pwa-icons.js`) were left unchanged — separate assets, not part of this request.

**Files changed:**
- `app/blogs/[slug]/page.tsx` — natural-ratio hero cover, 1200×630 related thumbnails
- `components/admin/BlogForm.tsx` — contain preview, `max-h-64`, label
- `app/icon.tsx`, `app/apple-icon.tsx` — reference-matched mark

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing**; `npm run build` succeeds with `/icon` and `/apple-icon` static (only the two pre-existing Sentry/`instrumentation.ts` Edge warnings). Both icons were rendered to PNG in a temporary vitest harness and their pixel bounding boxes measured with `sharp`: 32px → 96.9% width / 28.1% cap / 3.1% gap; 180px → 96.7% / 27.8% / 3.3%. The harness was removed after verification.

---

### Phase 20: Blog Share/Copy Link Pointed at `/blogs`, Not the Post (24 October 2026)

**What I was trying to do:** Fix the Share and Copy Link buttons on blog detail pages, which were producing `https://www.propcinity.in/blogs` instead of the individual post URL when the reader arrived via client-side navigation.

**Problem — URL captured during render:**
`components/blogs/ShareButtons.tsx` read the address during render:
```ts
const url = typeof window !== 'undefined' ? window.location.href : ''
```
Next.js renders the new page *before* it updates the address bar, so clicking a post from `/blogs` captured the old `/blogs` URL and both buttons reused that stale value. A hard refresh looked correct — which is why the bug appeared random.

**Fix:**
- Build the link at **click time** from the slug: `` `${window.location.origin}/blogs/${slug}` ``. This no longer depends on render timing and preserves the host the reader is actually on (www or non-www).
- `ShareButtons` now takes `{ title, slug }`.
- **Share:** uses `navigator.share` when available; an `AbortError` (user closed the sheet) is ignored silently; any other failure falls back to copying. Desktop browsers without Web Share copy instead.
- **Copy:** Clipboard API first, then a hidden-textarea `execCommand('copy')` fallback for contexts without it. Success shows a `sonner` toast and a ✓ "Copied" state for ~2 seconds; failure shows an actionable error toast.
- `app/blogs/[slug]/page.tsx` passes `slug={blog.slug}`. A repo-wide search confirmed this is the only `<ShareButtons` usage.

**Files changed:**
- `components/blogs/ShareButtons.tsx` — click-time URL, share/clipboard fallbacks, toasts, copied state
- `app/blogs/[slug]/page.tsx` — passes `blog.slug`

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing**. Confirmed `<Toaster />` from `sonner` already exists in `app/layout.tsx`. Browser checks left for manual QA: `/blogs` → post (client-side) → Copy Link must paste `/blogs/<slug>`; Share on mobile must show the post URL and closing the sheet must not error; desktop Share must copy and toast.

---

### Phase 21: Squircle Corner Geometry Across the UI (24 October 2026)

**What I was trying to do:** Replace the circular-arc rounded rectangles used throughout the interface with squircle (superellipse) corners, matching the brand's smooth app-icon silhouette.

**Context:** The design system expresses corner size through `--radius-xs/sm/lg/xl` tokens plus Tailwind's `rounded-*` utilities. Those produce standard circular arcs, which read as generic "rounded boxes" rather than the continuous squircle curve of the mark.

**Fix:**
- Added one base-layer rule in `app/globals.css` applying `corner-shape: squircle` to `*, *::before, *::after`. It only affects elements that already have a `border-radius`, so no layout or sizing attributes changed.
- Excluded `[class*="rounded-full"]` with `corner-shape: round`, keeping pills, avatars, status dots, and circular icon buttons perfectly round instead of turning them into stretched squircles. The substring selector also covers responsive variants such as `md:rounded-full`.
- No component edits: every existing card, input, modal, image, and admin panel inherits the new corner geometry from the token/utility it already uses.
- Progressive enhancement: browsers without `corner-shape` support fall back to the existing `border-radius` silently.

**Files changed:**
- `app/globals.css` — global squircle rule + full-radius exclusion

**Verification:** `npx tsc --noEmit` clean; `npm run build` succeeds (only the pre-existing Sentry/`instrumentation.ts` Edge warnings). Verified against the production build with the browser: project cards, search input, and filter controls compute `corner-shape: superellipse(2)` (squircle), while every `rounded-full` element computes `superellipse(1)` (round). `npm run dev` currently fails with a pre-existing Next 16/Turbopack `next/font/google` resolution error unrelated to this change, so verification used `npm start`. Browser support: current Chrome/Edge and Safari 26+; older browsers keep round corners.

---

### Phase 22: Unit Plan Lightbox Flicker on Open/Close (24 October 2026)

**What I was trying to do:** Stop the enlarged unit-plan image from flickering when it opens or closes.

**Problem — animated fullscreen layer + no scroll lock:**
The unit-plan viewer in `ProjectDetailClient` mounted through `AnimatePresence` and animated `opacity` + `scale`, with `backdrop-blur-sm` on the fullscreen overlay. The background page was never scroll-locked. Animating a fixed fullscreen layer while the page state changes is the exact pattern `GallerySlider` already avoids — its code notes that instant mounting is much more stable on mobile.

**Fix:**
- Removed the `AnimatePresence`/`motion` fade-and-scale; the lightbox now mounts and unmounts instantly.
- Removed `backdrop-blur-sm` (expensive to re-rasterize every animation frame) in favour of a solid `bg-black/90` backdrop.
- Promoted the overlay to its own compositor layer: `translateZ(0)`, `backface-visibility: hidden`, `will-change: transform`, plus `overscroll-behavior: contain` and `touch-action: none`.
- Body scroll lock is deferred with `requestAnimationFrame` so it never lands in the same frame as the overlay mount, and is restored on close/unmount.
- Escape closes the viewer; added `role="dialog"` / `aria-modal` / labels and `loading="eager"` on the image.
- Applied the same instant, composited pattern to the `UnitConfigCard` floor-plan lightbox.

**Files changed:**
- `components/property/ProjectDetailClient.tsx` — unit-plan lightbox rewritten
- `components/property/UnitConfigCard.tsx` — same lightbox pattern

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing**; `npm run build` succeeds.

---

### Phase 23: Removed Sentry Edge Instrumentation Warnings (24 October 2026)

**What I was trying to do:** Eliminate the two build warnings claiming Node APIs (`process.stdout` / `process.stderr`) were used in the Edge Runtime, which Sentry's instrumentation loader also surfaced as transform errors.

**Problem — Node-only code in a dual-runtime file:**
`instrumentation.ts` ran the EPIPE guards at module scope and imported `setMaxListeners` from `node:events` at the top level. Next compiles `instrumentation.ts` for both Node and Edge, so the Edge copy referenced Node-only APIs and produced one warning per stream. The Sentry `valueInjectionLoader` then printed the same lines while injecting edge instrumentation.

**Fix:**
- Added `lib/node-process-guards.ts` containing the EPIPE handlers for stdout/stderr and the `setMaxListeners(20)` call — the `node:events` import now lives only in this module.
- `instrumentation.ts` now contains only `register()`; it dynamically imports the guard module inside the existing `NEXT_RUNTIME === 'nodejs'` branch, so the Edge bundle never includes the Node-only code.
- Node behaviour is unchanged: EPIPE protection and the raised listener cap still run in the server and dev processes, and the Sentry server/edge config imports are untouched.

**Files changed:**
- **new** `lib/node-process-guards.ts`
- `instrumentation.ts` — Node-only guards moved behind the runtime check

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing**; `npm run build` succeeds **with both Sentry Edge warnings gone** (only the pre-existing Serwist + Turbopack notice remains).

---

### Phase 24: Header Search Overflow & Broken Sitemap XML (28 October 2026)

**What I was trying to do:** Make the header search usable at phone and tablet widths without pushing the profile circle off-screen, and make `/sitemap.xml` valid again after a project slug containing `&` broke the XML.

**Problem — fixed-width search and a 14px input:**
The search field was `w-48` (192px) and `text-sm` (14px). On a ~390px phone that left no room for the logo, ✕ and the 36px avatar, so the avatar overflowed the right edge. iOS Safari also auto-zooms any focused input below 16px, which shifted the header sideways. At 768–1023px the logo, four nav links, 256px search field, ✕ and avatar added up to more than the header width, producing the same clipping.

**Fix — full-width mobile search, unchanged at `sm` and up:**
- Header gap is now `gap-3 sm:gap-4`.
- While search is open, the logo and the profile/sign-up action are hidden below `sm`, and the search form takes the remaining width (`flex-1`, `min-w-0`).
- The input is full-width on mobile with `text-base` (16px, no iOS zoom), `enterKeyHint="search"`, `autoComplete="off"`, an accessible label, and Escape-to-close. It returns to `sm:w-64` and `sm:text-sm` on larger screens.
- The ✕ button is `flex-shrink-0` with `aria-label`; the search trigger also has an `aria-label`.
- The desktop nav hides below `lg` while search is open (`hidden lg:flex`), so 768–1023px windows no longer overflow; it returns as soon as search closes.

**Problem — `xmlParseEntityRef: no name`:**
Next.js writes each `<loc>` as a plain template string without XML escaping. `ProjectForm` generated slugs with only `toLowerCase().replace(/\s+/g, '-')`, so "Hiranandani & Krisala Phase 3" became `hiranandani-&-krisala-phase-3`; `projectSchema` accepted it. Fetching the live sitemap reproduced the failure at line 154, column 50.

**Fix — encode at output, validate at the boundary, generate clean slugs:**
- `app/sitemap.ts`: added `seg()` (`encodeURIComponent` plus `%27` for apostrophes) and applied it to project and blog slugs. Normal slugs are unchanged; `&` becomes `%26`, so one bad slug can never invalidate the whole file again.
- `lib/project-schema.ts`: project slugs now must match `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`, rejecting `&`, spaces, uppercase, and leading/trailing/double hyphens.
- `components/admin/ProjectForm.tsx`: name changes now generate slugs with the shared `slugify()` helper (underscores to hyphens, leading/trailing hyphens removed).
- Data: queried all 21 projects and 1 blog; one published row had `hiranandani-&-krisala-phase-3`. Updated it to `hiranandani-krisala-phase-3` (no duplicate; no hard-coded old links in the repo) and purged 36 `projects:*` Redis keys.
- Local build note: Next's persistent fetch cache was replaying a 22 Aug response (8 obsolete slugs, one-year revalidate). Cleared `.next` before the verification build so the generated sitemap reflected current data.

**Files changed:**
- `components/layout/TopHeader.tsx` — responsive search, hidden logo/actions, tablet nav rule
- `app/sitemap.ts` — slug percent-encoding
- `lib/project-schema.ts` — slug format validation
- `components/admin/ProjectForm.tsx` — slugify on project name change

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing**; `npm run build` succeeds. Generated sitemap: **29 URLs** (10 static + 18 projects + 1 blog), valid XML, **0 bare ampersands**, corrected slug present. Production still serves the old invalid file until this deploy.

---

### Phase 25: Instant Explore & Dashboard, Cached Auth Checks (29 October 2026)

**What I was trying to do:** Stop `/explore` from waiting on a per-click server render and stop `/dashboard` from flashing a skeleton and re-querying Supabase every time it opens, without changing what the pages show.

**Problem — Explore was the only slow nav:** `getPublishedProjects()` and `fetchUnitConfigsByProjectIds()` used `createServerSupabaseClient()`, which calls `cookies()`. That opted `/explore` out of static rendering, so every click waited for a full server round-trip. There was no `loading.tsx`, `useSearchParams()` forced a client-only shell, every card played an entrance animation inside an already-animated wrapper, and Explore scored each project twice (once for Match %, once for the Dashboard list).

**Fix — cookie-free public reads + real loading state:**
- `services/projects.ts`: the public project list and its unit configs now use `createStaticSupabaseClient()`. Verified with the anon key: `unit_configs` is readable and `projects_public` has 18 published rows.
- `app/explore/page.tsx`: added `revalidate = 300` and switched to the direct `getPublishedProjects()` query. The Redis-backed `getPublishedProjectsCached()` helper uses Upstash's `no-store` fetch, which still opted the route out of static rendering; the direct query lets Next pre-render the page. The build now lists `/explore` in the prerender manifest.
- New `app/explore/loading.tsx`: instant skeleton while the first navigation resolves.
- `ExploreClient`: reads `?q=` from `window.location` instead of `useSearchParams()`, seeds the shared client project cache from `initialProjects`, and passes its precomputed `breakdownMap` into `rankProjectsByIntent()` so projects are scored once.
- `ProjectCard`: removed its own `motion.div` entrance (the parent already animates each card).

**Problem — Dashboard reloaded every time:** the shared project cache was 60 seconds and each of three files created it with its own TTL. State started empty, so even a warm cache painted a skeleton first. Every visit also ran `auth.getUser()` + a `user_profiles` query, a `saved_projects` query, and an intent upsert.

**Fix — one cache, stale-while-revalidate, cached auth:**
- New `lib/projects-client-cache.ts` owns the single `projects:all` cache with a 5-minute TTL; Dashboard, Compare and `useDashboardMembership` all import it.
- Dashboard initializes projects/intent/selection from memory/localStorage, shows stale data immediately, refreshes in the background only when stale, and keeps stale data if the refresh fails.
- `lastSavedPullAt` skips the `saved_projects` pull for 5 minutes; `syncIntentToSupabase()` skips an upsert when the serialized intent has not changed.
- `useGuestMode()` caches only a **registered** result for 5 minutes (guests are always re-checked, since they can finish onboarding at any time). `signOut()` calls `resetGuestModeCache()`.

**Known trade-offs:** Explore data can be up to 5 minutes old unless an admin save triggers `revalidatePath('/explore')`. A registered user's session is re-checked at most every 5 minutes; a session revoked elsewhere keeps working until then or until sign-out.

**Files changed:**
- **new** `lib/projects-client-cache.ts`
- **new** `app/explore/loading.tsx`
- `app/dashboard/page.tsx`
- `app/compare/page.tsx`
- `app/explore/page.tsx`
- `components/property/ExploreClient.tsx`
- `components/property/ProjectCard.tsx`
- `hooks/useDashboardMembership.ts`
- `hooks/useDashboardSelection.ts`
- `hooks/useGuestMode.ts`
- `lib/dashboard-list.ts`
- `lib/intent-sync.ts`
- `lib/supabase-auth.ts`
- `services/projects.ts`

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **44/44 passing**; `npm run build` succeeds (only the pre-existing Serwist/Turbopack notice). `/explore` is prerendered (ISR, 300s). Anon-key check: `unit_configs` readable, 18 published projects. No new dependencies. Browser timing at 360/390/768/800/1024px was not measured here; the request's manual test checklist remains.

---

### Phase 26: Cross-Device Preferences & Dashboard Picks (30 October 2026)

**What I was trying to do:** Make the same account show the same Match % and the same Dashboard on phone and desktop, instead of each browser keeping its own preferences and added/removed projects.

**Problem - two devices, two answers:** Match % is computed from the local intent. Onboarding stored budget / city / BHK / purpose / timeline in separate columns but only `subLocations / propertyType / preferences / importanceRatings` in `intent_data`, so a device that pulled `intent_data` alone scored with an incomplete intent. The Dashboard only pulled when local intent was missing, and it pushed its local copy on every visit, so the last Dashboard opened overwrote the other device. `curatedIds` / `rejectedProjectIds` had no server table at all. Nothing recorded when data changed.

**Fix - newest timestamp wins:**
- New `lib/cloud-sync.ts`: `stampIntent`, `rebuildIntentFromRow` (columns fill gaps; a complete `intent_data` wins), `pushIntent`, `reconcileIntent`, `touchPicks`, debounced `schedulePicksPush`, `reconcilePicks`, and `syncAll`.
- New `components/layout/CloudSync.tsx`, mounted once in `ClientLayoutExtras`: syncs on load, focus, network return, visibility, and `SIGNED_IN`; minimum 20 seconds between syncs. The sign-in sync is deferred with `setTimeout` to avoid the Supabase auth-lock warning.
- New `user_dashboard_picks` migration: one row per user, arrays for curated/rejected ids, timestamp, RLS limited to `auth.uid() = user_id`.
- Onboarding now stamps the intent, stores the FULL intent in `intent_data`, writes the same timestamp to `updated_at`, and uploads the picks reset. Personal-info edits are stamped and pushed.
- Every add / remove / restore in `lib/dashboard-list.ts` now stamps the picks and schedules an upload. The Dashboard no longer pushes intent on every visit.
- Dashboard, Explore, Compare, and project-page membership re-read when `INTENT_EVENT` fires; picks changes use the existing `curatedUpdated` event.
- Sign-out clears the new picks timestamp.

**Verification:** `npx tsc --noEmit` clean; `npx vitest run` **48/48 passing** (4 new cloud-sync tests); `npm run build` succeeds, `/explore` still static ISR (5m). `user_intents` columns are readable. `user_dashboard_picks` is **not in the Supabase schema yet** (`PGRST205`), so the migration file is ready but the SQL still has to be run in the Supabase SQL editor; until then picks sync is local-only. Two-device testing was not performed.

**Known follow-up:** Profile -> Preferences "Reset" only removes the local intent; CloudSync will re-adopt the remote row until that reset also writes a tombstone or clears the server copy. The saved-projects list remains per-device, as noted in the request.

**Files changed:**
- **new** `lib/cloud-sync.ts`
- **new** `components/layout/CloudSync.tsx`
- **new** `supabase/migrations/20261029_user_dashboard_picks.sql`
- **new** `tests/cloud-sync.test.ts`
- `lib/storage.ts`
- `lib/intent-sync.ts`
- `lib/dashboard-list.ts`
- `components/layout/ClientLayoutExtras.tsx`
- `components/onboarding/UserIntentForm.tsx`
- `app/profile/personal-info/page.tsx`
- `app/dashboard/page.tsx`
- `components/property/ExploreClient.tsx`
- `app/compare/page.tsx`
- `hooks/useDashboardMembership.ts`
- `lib/supabase-auth.ts`

---

### Phase 27: Mobile Polish, One Orange & a "Why This Fits You" Tab (2 November 2026)

**What I was trying to do:** A focused mobile-polish pass with four threads — remove the flicker when toggling the sticky Contact CTA on the project page, stop cards/tabs zooming after the match % sheet closes, collapse three different oranges into one brand token, and surface the existing fit-reasoning component as its own project-page tab instead of burying it in Overview.

**Problem 1 — Contact CTA flicker:** `ProjectDetailClient` swapped the collapsed FAB and the expanded panel through `<AnimatePresence mode="wait">`. The first layer unmounted, the page painted a blank frame before the second mounted, and the two layers sat at different `bottom` offsets, so the swap visibly jumped.

**Fix:** Removed `AnimatePresence` from the CTA and kept both layers permanently mounted. Each animates only `transform` + `opacity` (with `visibility`) via CSS transitions, so the swap is GPU-composited and never leaves an empty frame. The hidden layer is `inert`, `aria-hidden`, `invisible` and `pointer-events-none`; the hidden FAB also gets `tabIndex={-1}` so it cannot be focused or tapped. `AnimatePresence`/`motion` stay imported because the dashboard hint and other animations still use them.

**Problem 2 — cards and tabs zoomed after closing the sheet:** Four causes stacked on top of each other:
1. vaul set `body { position: fixed }` on iOS Safari when a drawer opened, then restored the body and called `scrollTo` on close, forcing a reflow.
2. `ProjectCard`'s image used `group-hover:scale-105`; on touch screens `:hover` sticks after a tap and is dropped when the sheet closes, so the image snapped back.
3. Dashboard card wrappers used `motion.div layout` plus `scale` in `initial`/`animate`/`exit`, so a layout re-measure distorted them.
4. `backdrop-blur-sm` on the overlay re-rasterized the whole screen.

**Fix:**
- Added `noBodyStyles` and `preventScrollRestoration` to `Drawer.Root` and removed `backdrop-blur-sm` from the overlay in `PropertyFitBadge`, `LeadQualificationSheet`, `CallbackRequestSheet`, and `AskAIModal`. `noBodyStyles` only disables vaul's iOS body hack; page scroll is still locked by the Radix dialog layer vaul is built on.
- Hover zoom on the card image and the small round add/remove buttons is now gated behind `[@media(hover:hover)]` in `ProjectCard`, plus the matching buttons in `ExploreClient` and the dashboard remove button.
- Dashboard wrappers switched from `layout` to `layout="position"` (still slides cards when one is removed, never scales them) and dropped `scale` from the animation. The `exit` prop was dead code — those `motion.div`s are not direct children of an `AnimatePresence`.

**Problem 3 — three oranges:** `--primary` was `#FF4500` while `--primary-strong` was `#C23700` (about 50 usages), and `ProjectMarker` hard-coded a third, `#FF5722`.

**Fix:** `--primary-strong` is now `var(--primary)` — every existing `var(--primary-strong)` / Tailwind `primary-strong` usage updates automatically and the two can never drift again. The token and the Tailwind color were kept, not renamed. Both `#FF5722` occurrences in `ProjectMarker` (label background and pin fill) became `#FF4500`.

**Problem 4 — no fit tab:** `WhyThisFitsYou` already existed with `variant="detail"`, but the project page never rendered it; the match card lived inside Overview with no tab of its own.

**Fix:**
- Added `{ id: 'why-fits', label: 'Why This Fits You' }` to `TABS`. The existing scroll-spy and `handleTabClick` iterate `TABS` and look up `section-${id}`, so no other nav code changed. `'why-fits'` was deliberately **not** added to `lockedTabs`, so guests see it with the sign-up prompt.
- Overview's large match card was replaced by a compact badge plus "Why this fits you" link that calls `handleTabClick('why-fits')`.
- New `section-why-fits` between Overview and Location renders the reasons list plus `MatchBreakdown`, or a preferences/sign-up prompt when no intent exists.
- `WhyThisFitsYou` gained an optional `hideTitle` prop (the parent section renders the heading) and its icon chip changed from the dark-theme `bg-white/5` to `bg-[var(--surface)] border border-[var(--border)]`, which is visible on the light card.

**Files changed:**
- `app/globals.css` — `--primary-strong: var(--primary)`
- `components/map/ProjectMarker.tsx` — both `#FF5722` → `#FF4500`
- `components/property/ProjectDetailClient.tsx` — CSS-transition CTA, `why-fits` tab and section, compact Overview link, `WhyThisFitsYou` import
- `components/property/WhyThisFitsYou.tsx` — `hideTitle` prop, light-surface icon chip
- `components/property/PropertyFitBadge.tsx`, `components/conversion/LeadQualificationSheet.tsx`, `components/conversion/CallbackRequestSheet.tsx`, `components/ai/AskAIModal.tsx` — `noBodyStyles` / `preventScrollRestoration`, no blur overlay
- `components/property/ProjectCard.tsx`, `components/property/ExploreClient.tsx`, `app/dashboard/page.tsx` — hover-only zoom, `layout="position"`, scale removed

**Verification:** `npm run typecheck` clean; `npm run check:no-emoji` clean; `npm test` **75/75 passing** across 12 files; repo-wide grep for `c23700|ff5722` (ts/tsx/css/mjs, excluding `node_modules`/`.next`) returns nothing. Manual device QA is still pending: toggling Contact 10× on iOS Safari and Android Chrome, tab scroll-spy positioning under the sticky bars, guest tab access, sheet close by swipe/X/overlay on Dashboard and Explorer, and confirming `#FF4500` across buttons, badges, bottom nav, tabs, compare and map pins. Accessibility note recorded, not changed: white on `#FF4500` is roughly 3.5:1 — fine for bold/large text, below AA for small regular text.

---

### Phase 28: Card Buttons Under the Toolbar & Slim Explore Bar (2 November 2026)

**What I was trying to do:** Stop the orange add/remove buttons and card tooltips painting on top of the Explore search bar while scrolling, and give the page back its vertical space. The sticky area had grown to seven stacked rows (preference banner, search row, expanding filter panel, city prompt, result count, active chips), roughly 175px under a 64px header on a laptop, and opening filters pushed the cards further down.

**Problem 1 — equal z-index, later DOM wins:** The toolbar and the card buttons were both `z-30`. Because the cards come after the toolbar in the DOM, the buttons painted over it; some tooltips used `z-50`, which was worse.

**Fix — one layering rule:** header `z-50` > sticky toolbar `z-40` > card content `z-10` / `z-20`. Changed the dashboard toggle in `ProjectCard` and `ExploreClient` and the two overlays in the dashboard page from `z-30` to `z-10`; the units and RERA tooltips in `ProjectCard` went from `z-50` to `z-20`.

**Problem 2 — the toolbar ate the screen:** Only the search / Filter / Sort / View row needs to stay reachable; everything else was informational and was being pinned along with it. The filter panel also expanded inline, pushing cards down mid-scroll.

**Fix — one slim sticky row, everything else in flow:**
- New `hooks/useMediaQuery.ts` (SSR-safe, false on first paint) and `hooks/useScrollHidden.ts` (rAF-throttled, hides after 160px of downward scroll, returns on scroll up).
- `ExploreClient` is now `sticky top-16 z-40` with the single controls row. On mobile only it slides away with `-translate-y-full` while scrolling down, but never while the filter panel or sort menu is open (`hideToolbar = barHidden && !showFilters && !sortOpen`).
- The preference banner, city prompt, result count and active-filter chips moved into a new non-sticky block above the cards, in that order.
- The inline expanding filter row was extracted into a single `filterPanel` constant (the existing markup, minus the old "Clear all" in the body) with a footer that owns "Clear all" and "Show N projects".
- Desktop: Filter opens an absolutely positioned dropdown under the toolbar (`top-full`, `max-h-[70vh]`, scrollable) over the cards, plus a transparent fixed click-catcher behind it and Escape-to-close. Cards never move.
- Mobile: Filter opens a portaled bottom sheet over the bottom nav, with a dim backdrop, drag handle, `max-h-[85vh]`, and footer padding that clears the home bar. Tapping the backdrop closes it.
- The Filter button now advertises `aria-haspopup="dialog"` in addition to its existing `aria-expanded` / `aria-controls`.
- Main content padding changed from `py-6` to `pt-4 pb-6` so the gap under the info block is not doubled.
- No permanent transform or `will-change-transform` was added to the sticky element: a transformed ancestor would become the containing block for the `fixed` backdrop and break it.

**Left alone:** `app/compare/page.tsx` still uses `sticky top-16 z-30`. It has no `z-30` card buttons, so there is no visible overlap; changing it to `z-40` is only needed if one appears.

**Files changed:**
- **new** `hooks/useMediaQuery.ts`
- **new** `hooks/useScrollHidden.ts`
- `components/property/ExploreClient.tsx` — z-index, state, `filterPanel`, slim toolbar, desktop dropdown, mobile sheet, flow info block
- `components/property/ProjectCard.tsx` — card button and tooltip z-index
- `app/dashboard/page.tsx` — two overlay z-index values

**Verification:** `npm run typecheck` clean; `npm run check:no-emoji` clean; `npm test` **75/75 passing** across 12 files. Manual checks still pending: scrolling cards under the toolbar at 1920×1080, 1366×768 and phone width; desktop dropdown overlay / outside-click / Escape / live "Show N"; mobile hide-on-scroll-down and return-on-scroll-up; bottom sheet over the bottom nav with safe-area footer; guest Filter toast still blocking the panel; portaled Sort menu still positioned from `sortButtonRef`; active-count badge still visible.

---

### Phase 29: Compare Page Depth, Section Headers & "Best" Tags (2 November 2026)

**What I was trying to do:** Make the compare table actually useful. It only covered about eight things (Match %, matched-unit price, Location Match, Builder, RERA Status, Possession, Construction, amenity yes/no), even though `Project` already carries pricing, area, EMI inputs, down payment, parking, facing, project specs, certificates, litigation, RERA dates, builder experience, nearby places, payment plans, bank approvals and pros/cons. The "Differs" pill also sat inline after the label and wrapped awkwardly.

**Fix — grouped rows, optional rows, Best tags:**
- `Row` gained `section`, `optional`, `best` (`min`/`max`) and `diff` flags, plus module-level helpers: `section()`, `muted`, `yes`, `no`, `bulletList`, `unitsOf`, `minMax`, `monthYear`, `avgPricePerSqft`, EMI constants, `parseDistanceM`, `nearest`, `NEARBY_ROWS` and `triState`.
- About 25 rows now live in 11 sections: Your match, Key facts, Pricing & size, Project specs, Status & timeline, Legal & RERA, Builder track record, Location, Financing, Pros & cons, Amenities. Section header rows repeat the project names in the desktop table, and mobile gets a heading above each group.
- `optional` rows disappear when no compared project has data, so the table never becomes a wall of "Not listed".
- Green **Best** appears on the lowest/highest key only when at least two numeric values differ: price from, price/sq ft, EMI, down payment, parking, construction %, builder experience, delivered projects, nearest places, total amenities.
- EMI uses the same defaults as the project page calculator (85% loan, 8.5%, 20 years) and keeps its explanatory caption.
- New **Differences only** toggle with a live row count, plus an empty-state message when the projects match on every row. `diff: false` keeps IDs, certificates and pros/cons out of the "Differs" calculation.
- Guest gating is unchanged: the first four visible rows stay clear; the rest remain inside `GuestGate`, sections included. `visibleRows` is filtered before slicing, so guests always get the first four real rows.
- Two literal `Date.now()` calls would have tripped `react-hooks/purity`; a stable `nowMs` is captured once with `useState(() => Date.now())` and used for the RERA-expiry check.

**Fix — Differs pill and column width:**
- `rowHeading` is now a full-width flex row: label wraps on the left, the pill is `ml-auto shrink-0` on the right.
- Feature column grew from 160px to 192px (`w-36 sm:w-48`, min/max 144/192), and the table `minWidth` uses `+ 192`. The locked-table label cell matches and no longer forces `whitespace-nowrap`.

**Files changed:**
- `app/compare/page.tsx` — imports, row model + helpers, ~25 grouped rows, filtering/Best/section logic, mobile + desktop JSX, widths
- `lib/guest-config.ts` — comment only, clarifying the four free rows

**Verification:** `npm run typecheck` clean; `npm run check:no-emoji` clean; `npm test` **75/75 passing**; `npx eslint . --quiet` clean (after replacing the impure `Date.now()` render calls). Manual checks still pending: Differs pill placement on desktop/mobile, section names repeating project names, optional-row hiding, Best tags only on differing values, Differences-only empty state, guest blur with section headers, and 3-4 project scroll/sticky-column behaviour. No `builderScore` or trust score was added.

---

### Phase 30: Compare Page Mobile Polish — Project Cards, Remove Alignment & Arrow Highlights (2 November 2026)

**What I was trying to do:** Make the compare page usable at phone width. The Projects card was a plain name-plus-Remove list, the Remove buttons shifted horizontally because they were `mx-auto`, and the green "BEST" pill looked like a button rather than a data highlight.

**Fix — right-aligned Remove buttons:**
- `removeButton` now takes `align: 'center' | 'right'`. Desktop keeps `mx-auto` under the project name; list rows use `ml-auto` with a visible pill outline, `bg-white`, and `shrink-0`, so the button always sits at the same right edge even when names are long.

**Fix — best value instead of a pill:**
- Added `Row.tone` (`'primary' | 'muted'`) so the best highlight can override a row's default colour.
- "Price From" is now `tone: 'primary'` and its value inherits colour; "Construction" is `tone: 'muted'` with a bold percentage caption. Non-best values keep their normal colours.
- `renderCell` dropped the "Best" pill. The best cell now uses `text-[var(--success)]`, a `TrendingDown`/`TrendingUp` icon depending on `best: 'min' | 'max'`, and a screen-reader prefix ("Best value, lowest/highest: "). The wrapper is a row-aligned flex, not a stacked pill.

**Fix — richer project identity:**
- New `ProjectAvatar` component: a square image thumbnail (or the project's initial on `--primary-light` when there is no image). `alt=""` because the name is always adjacent.
- Mobile "Projects" section is now a count header plus mini cards: 56px avatar, display-font name, pin + location, orange "From Rs" chip, green "% match" chip, and the right-pinned Remove button.
- Every mobile comparison row now shows a 28px avatar beside the project name, in both the free list and the blurred guest list.
- Desktop best cells get a soft `bg-[var(--success-light)]` tint; the avatar work stays mobile-only.

**Files changed:**
- `app/compare/page.tsx` — imports, `Row.tone`, `ProjectAvatar`, tone on Price From/Construction, `renderCell`, `removeButton`, mobile Projects card, mobile row avatars, best-cell tints

**Verification:** `npm run typecheck` clean; `npm run check:no-emoji` clean; `npm test` **75/75 passing**; `npx eslint app/compare/page.tsx --quiet` clean. Manual phone-width checks still pending: Remove alignment with long names, mini-card chips, desktop header Remove still centred, green arrow highlights on price/sq ft, EMI, down payment, construction and nearest metro, no "BEST" pill anywhere, mobile thumbnails in every row, and unchanged guest blur/gating.

---

### Phase 31: Compare Page Fixes & Site-Wide Tabular Numbers (3 November 2026)

**What I was trying to do:** Stop the compare page overflowing horizontally at phone width, make the selected-project cards and Remove buttons consistent, normalise distance formatting, and make numeric values use equal-width digits across the whole site.

**Fix — removed Pros & cons from Compare:**
- Deleted the `bulletList` helper and the whole `Pros & cons` section (`Top Pros`, `Watch Outs`). `Project.pros` / `Project.cons` and the project detail page are untouched.
- Guest gating is unchanged (`GUEST_LIMITS.compare.visibleRows` stays 4). Pros & cons sat after Financing, so deleting it only shifted later Amenities rows upward. **No previously locked row became free**: guests still see the same first four rows (Price From, Config, Builder, RERA Status).

**Fix — consistent selected-project cards:**
- Mobile cards are now a three-row CSS grid: 56px thumbnail spanning all rows, name in the top-left, Remove in the top-right corner, location below, price chip bottom-left and match chip bottom-right. Pills use `whitespace-nowrap` so they never wrap, and the name may take two lines instead of truncating to a fragment.
- `removeButton` now has `'center' | 'corner' | 'icon'` variants. Mobile cards use `corner`; the desktop table header uses a 32px round `icon` button absolutely pinned to the top-right of each project column. The centred variant remains available.
- With a missing price the grid keeps its shape (empty span), and with no saved preferences the match chip is simply absent; the layout does not collapse.

**Fix — stable distances and values:**
- Added `lib/distance.ts` with `parseDistanceM` (moved out of the compare page) and `formatDistance`. Distance values now render consistently as `800 m`, `1 km`, `1.06 km`; the raw value is kept in the `title` for context.
- `renderCell` reserves a permanent 24px left gutter for the best-value trend arrow (absolutely positioned) and gives centred cells symmetric `px-6`, so best and non-best cells share the same geometry.
- Extracted `renderMobileRowItem(row, p)` and used it in both the free and guest-locked lists. Each row is a fixed `minmax(0,1fr) minmax(0,55%)` grid with `min-w-0` and `break-words`; the best row only changes background colour, never geometry. Removed the old `shrink-0` value wrapper that caused the page to widen.
- Near rows use `line-clamp-2 break-words` for the place name and `whitespace-nowrap tabular-nums` for the distance.

**Fix — tabular numbers site-wide:**
- `body` now sets `font-variant-numeric: tabular-nums`; `input`, `button`, `select`, `textarea` and `optgroup` inherit it explicitly because form controls reset the font shorthand.
- Added the `.nums-proportional` opt-out and applied it only to the blog article body (`.blog-content`). No `normal-nums` and no `font-feature-settings` rules exist anywhere.
- Checked the fonts in a real browser: Plus Jakarta Sans (body) rendered `1111` and `0000` at the same width (38.4px), and Syne (`h1`) also matched (241.2px), so both fonts support tabular figures. No `.font-num` fallback was needed.

**Files changed:**
- `app/compare/page.tsx` — removed `bulletList` and Pros & cons, imported shared distance helpers, new card grid, `removeButton` variants, gutter `renderCell`, `renderMobileRowItem`, formatted nearby distances, desktop header icon Remove
- `lib/distance.ts` — new `parseDistanceM` / `formatDistance`
- `tests/distance.test.ts` — parser and formatter coverage
- `app/globals.css` — global tabular-nums rule, form-control inheritance, `.nums-proportional`
- `app/blogs/[slug]/page.tsx` — `.nums-proportional` on the article body only
- `journal.md` — this phase

**Verification:** `npm run typecheck` clean; `npm test` **80/80 passing** across 13 files; `npm run check:no-emoji` clean; ESLint clean for the changed files. Headless Chrome checks at 360, 375, 414, 768 and 1280px all reported `documentElement.scrollWidth === clientWidth` (zero overflow). At 375px every project card measured the same width, name and Remove x-position; all nearest-distance values shared the same right edge (342px). Desktop header Remove buttons measured 32x32px at the top-right of each project column.

**Not visually verified:** the saved-preferences state (the `% match` chip) was not exercised because the browser session was a guest; its layout is the same flex row as the price chip. Guest-locked rows were intentionally blurred in screenshots, so their row geometry was verified by measurement only.

---

### Phase 32: Post-Deploy Fixes — Node Pin, Display Numerals & Remove Button (3 November 2026)

**What I was trying to do:** Fix the first Vercel build failure after Phase 31, make the large price/KPI numerals look correct, and align the Compare page's Remove control with the rest of the product.

**Fix — Vercel build / Node version:**
- The Vercel log showed the project requesting `"node": ">=24.0.0"`, which overrode the Project Setting of `24.x` and made Vercel use Node 26. The build then failed inside Turbopack's `next/font/google` Syne resolution (`@vercel/turbopack-next/internal/font/google/font`).
- Pinned `engines.node` to `24.x` (matching `.nvmrc`) so Vercel uses the supported Node 24 line instead of floating to Node 26. `npm run build` passes locally.

**Fix — large numerals:**
- The site-wide `tabular-nums` rule was also applying to Syne. Syne's tabular figures are wider and heavier; a 26px display price grew from 145px to 156px and looked loose around the decimal.
- Added an override so display type (`h1`-`h6`, `.font-display`, and elements with an inline `--font-display` family) uses `proportional-nums`. Body copy, tables, distances and form controls keep tabular figures.

**Fix — Remove button consistency:**
- Desktop Compare header Remove now uses the same treatment as the Dashboard/Explore card actions: a 28px dark translucent circular icon button at `top-3 right-3`, white icon, backdrop blur, 60% opacity, hover to `--danger`, with a `Remove from comparison` title.

**Fix — Compare drawer header controls:**
- The clear-all and collapse icons were muted grey with no container, so they disappeared against the drawer. Both are now 32px circular buttons with a `--border-strong` outline, `--surface` fill, `--text-secondary` icons, larger 16px glyphs, danger/neutral hover states and focus rings. Titles and `aria-label`s are unchanged.

**Files changed:**
- `package.json` — `engines.node` pinned to `24.x`
- `app/globals.css` — proportional figures for display type
- `app/compare/page.tsx` — dashboard/explore-style icon Remove
- `components/property/CompareBar.tsx` — visible clear/collapse drawer controls
- `journal.md` — this phase

**Verification:** `npm run typecheck` clean; `npm test` **80/80 passing**; `npm run check:no-emoji` clean; `npm run build` succeeds. Computed styles confirm display prices are `proportional-nums` while body text stays `tabular-nums`. The Compare header Remove measures 28x28px at the top-right of each project column. The drawer controls screenshot at 390px and 1280px shows the outlined clear/collapse buttons at 32x32px with `rgb(82, 82, 82)` icons on a white fill.

---

## Tech Stack Summary

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Database | Supabase (Postgres + RLS + pgvector) |
| Auth | Supabase Auth (users) + Custom HMAC+TOTP (admin) |
| AI | OpenAI (embeddings + chat) |
| Storage | Cloudflare R2 |
| Email | Resend |
| Analytics | PostHog + Google Analytics + Google Tag Manager |
| Error Tracking | Sentry |
| Rate Limiting | Upstash Redis |
| PWA | Serwist |
| Deployment | Vercel |
| Node.js | >=24.0.0 |

---

## Recurring Themes & Struggles

1. **AI Chat iterations** — I went through 12+ iterations on the AI chat interface, switching between localStorage and persistent caching, guest gating strategies, and rate limiting approaches. Phase 12 debugging alone spanned 8 commits across a single evening. Phase 13 added 4 more features to the same page.

2. **GallerySlider** — I built the GallerySlider component at least 8 times across August, trying to get touch gestures, swipe navigation, and fullscreen preview working perfectly.

3. **Admin auth** — The admin authentication system went through multiple rewrites, from simple password auth to HMAC+TOTP with session management and IP allowlisting.

4. **Matching algorithm** — The project matching engine was continuously refined, evolving from simple filter-based matching to intent-based scoring with embeddings.

5. **Reverts** — Several features were built, reverted, and rebuilt (GallerySlider, auth flows, PWA support), indicating iterative development and quality standards.

6. **Silent failures** — A recurring pattern: the frontend swallows API errors behind generic "I'm having trouble connecting" messages, hiding real issues. Phase 12 fixed this for the AI chat, but the pattern likely exists elsewhere in the codebase.

7. **Serialization traps** — `Infinity`, `undefined`, and non-JSON-safe values silently corrupt request bodies. The `userIntent.budget.max = Infinity` bug wasted hours because `JSON.stringify` converts it to `null`, and Zod silently rejects it with a generic "Invalid request". Phase 13 resolved this by filtering `Infinity` values before serialization.

8. **Dead UI elements** — The "Talk to Expert" button was a `tel:` link that did nothing useful on desktop. A common pattern: CTA buttons get wired to placeholder implementations during development and never get replaced with proper flows.

---

## What Remains (As of 20 September 2026)

- AI chat general Q&A now fully functional with location-based project recommendations — monitor quality and tune prompts over time
- `userContext` (buyer preferences) is now sent to the AI for personalized answers — the Infinity/null serialization issue was resolved by filtering it at the API boundary
- The matching engine is functional but likely needs more tuning
- Admin dashboard is comprehensive but may need UX refinement
- No visible test coverage (vitest configured but test files not prominent)
- No visible CI/CD pipeline beyond GitHub Actions for lint/build
- The generic error messages throughout the app should be replaced with surfaced API errors (done for AI chat, pending for other routes)
- Location keyword list for AI chat is hardcoded — could be replaced with a dynamic DB lookup or embeddings-based search

---

## Lessons Learned

1. **Test with real data, not mock UUIDs.** The all-zero UUID hack (`00000000-...`) passed schema validation but caused a silent 404 that the frontend swallowed for weeks.
2. **Don't suppress errors in the frontend.** Generic "something went wrong" messages hide real bugs. Surface the actual error — even if it's ugly, it's diagnosable.
3. **Wrap async infrastructure in try/catch.** Redis, Supabase auth, and rate limiters can all throw. If one fails, the whole request shouldn't crash.
4. **Validate at boundaries.** `Infinity` is a valid JavaScript number but invalid JSON. Catch these conversions before they hit `JSON.stringify`.
5. **Simple is better.** The AI chat finally works after stripping `userContext` and `projectId` from the request. Sometimes the simplest payload is the right one.
6. **CTAs need real implementations.** A "Talk to Expert" button that opens a phone dialer is worse than no button — it looks functional but fails silently on desktop. Always wire CTAs to proper forms or flows.
7. **Gate features behind onboarding.** An AI chat without user context gives generic, useless answers. Restricting access to onboarded users ensures the AI always has budget/location/BHK data to work with.

---

## Commit Statistics

- **Total commits:** 334
- **First commit:** 20 April 2026
- **Last commit:** 3 November 2026
- **Active development:** ~5 months
- **Most active period:** Late August - Early September 2026 (daily commits)
- **Longest gap:** 15 May - 26 May 2026 (11 days)

---

## Admin Panel UX Overhaul & Lead CRM (3-5 November 2026)

**What I was trying to do:** Turn the admin panel from a collection of forms into a fast daily workspace, and give the sales side a real lead pipeline with accountability.

- Added a shared admin UI kit (Button variants and loading states, Badge, PageHeader, StatusBadge, EmptyState, FilterBar, Drawer, DataTable, BulkBar, ConfirmDialog/Modal with focus trapping) and removed native `confirm`/`alert` calls.
- Rebuilt navigation with grouped, collapsible sections, live count badges, real breadcrumbs, a rewritten header with search and an "Acting as" advisor selector, plus a Cmd/Ctrl+K command palette.
- Built the lead CRM workspace: saved views, desktop table and mobile cards, a drag-and-drop stage board, lead drawer with SLA, score explanation and activity timeline, quick logging, status/lost-reason dialogs, bulk actions and keyboard shortcuts.
- Added the CRM schema (advisors, lead activity timeline, assignment and contact timestamps, follow-ups, site visits) and an O(1) dashboard stats RPC with a count-query fallback.
- Rebuilt the Overview around an attention queue, KPI grid, pipeline and intent breakdowns, with deep links into filtered lead views.
- Rewrote Settings as Notifications, Locations, Advisors and Access tabs, including advisor CRUD, and added local autosave/draft recovery plus a before-unload guard to the project form.
- Added an append-only `admin_audit_log` migration, a non-blocking audit helper wired into admin writes, and `/admin/activity` with search, entity and advisor filters, mobile cards and deep links back to leads.
- Fixed the notification-email setting key mismatch (`lead_notification_email`) and tightened settings validation.

**Key decisions:**
- One shared password plus TOTP stays the auth model; advisors are attribution labels, not separate logins.
- Lead priority sorts by intent score, then oldest first; SLA windows are 2h hot, 24h warm, 72h cold.
- New CRM migrations are additive only because `leads` predates them.
- Audit writes never block or fail the mutation they describe.
- `@dnd-kit/core` is the only new dependency, used for the pipeline board.

**Verification:** `npm run typecheck`, `npm test` (19 files / 115 tests) and `npm run check:no-emoji` pass. Live databases still need `20261102_lead_crm.sql`, `20261103_dashboard_stats.sql` and `20261104_admin_audit_log.sql` applied.

---

## Admin Login, Leads & Flicker Fixes (5 November 2026)

**What I was trying to do:** Stop the admin login page from reloading itself on mobile, make the lead list load again, and remove the flash/re-rank that made Dashboard and Explore feel unstable.

- Fixed the mobile login loop: `/admin/login` no longer mounts `Sidebar`/`AdminHeader` (and their authed count polling), `adminFetch` refuses to redirect while already on a login path, and successful login now does a hard navigation so the new cookie is always sent.
- Restored the leads query by moving the filter/sort helpers out of the route file, where only `GET` may be exported, and added Postgres `code`/`message`/`details` to the server logs while keeping them out of client responses.
- Made new consultation and callback leads immediately due for follow-up so they appear in the default "Today" view, and added a backfill migration for existing `new` consultation leads. Cold-pool leads intentionally stay out of Today.
- Added an opacity-only `page-enter` fade on route changes; no transform is animated, so fixed-position BottomNav, toasts and sticky bars keep working.
- Stabilised Dashboard: an `intentChecked` gate prevents the "No matches yet" flash while the cloud intent is fetched, intent objects are compared before state updates so mobile focus/visibility events do not re-rank the grid, and card layout animation was removed.
- Made Explore derive its filtered list with `useMemo` instead of syncing it through an effect, fades the grid in only after local preferences are read, and removed the per-card entrance animation that replayed on every filter, sort or intent change.

**Key decisions:**
- Confidence in the UI comes from gating on readiness (`intentChecked`, `prefsReady`) rather than from animating the transition between stale and fresh data.
- Only opacity is animated at page level; card-level entrance animation was removed where it caused repeated blinks.
- The route handlers stay thin: reusable lead query logic belongs in `lib/lead-filters.ts`.
- Production SQL remains a deliberate manual step; migrations are not applied from application code.

**Verification:** `npx tsc --noEmit`, `npm test` (19 files / 115 tests), `npm run build` and `npx eslint --quiet .` pass. Production still needs `20261102_lead_crm.sql`, `20261103_dashboard_stats.sql`, `20261104_admin_audit_log.sql` and `20261105_backfill_new_lead_followups.sql` applied in that order, plus the Redis, admin auth and Supabase service-role env vars.

---

## Admin Mobile Fixes: Login Loop, Flicker, User Delete, Leads Filters & Bell (6 November 2026)

**What I was trying to do:** Fix five mobile-facing problems in one pass — the production admin login that reloaded forever, flickering page/card animations, missing user deletion, a cluttered mobile leads filter row, and a notification bell whose links landed on empty views.

**1. Admin login loop (three root causes):**
- `app/sw.ts` now puts `/admin` and `/api/` in a `NetworkOnly` runtime-cache rule ahead of `defaultCache`, so a cached admin HTML/redirect can never loop. The offline fallback also refuses `/admin` documents. The reason is commented in the file.
- The admin session cookie changed from `sameSite: 'strict'` to `'lax'`.
- `POST /api/admin/auth` now refuses to issue a session in production when Redis is not configured (503 with an actionable error), instead of creating a cookie that `proxy.ts` can never validate.
- The login form verifies `/api/admin/counts` with the new cookie before navigating, and shows a private-mode/tracking-prevention message if the cookie was dropped.
- `adminFetch` keeps a 15-second, max-two-redirect memory in `sessionStorage` and stops a runaway 401 redirect loop.

**2. Flicker / animation timing:**
- `PageTransition` skips the keyed `page-enter` wrapper for `/admin`, so the persistent admin sidebar/header no longer remount and fade on every route change.
- `.page-enter` eased to 260ms with the shared cubic-bezier.
- New `lib/motion.ts` exports `EASE`, `fadeIn` and `sheetSpring`.
- Dashboard cards/empty state and Explore's sort menu/filter sheet use the shared transitions, respect `useReducedMotion()`, and the mobile sheet no longer uses a spring. Dashboard's `hasRenderedOnce` flag is set from an effect keyed on the skeleton state.

**3. Delete users:**
- `DELETE /api/admin/users` accepts 1–50 UUIDs, deletes `user_intents` and `user_profiles`, then `auth.admin.deleteUser` (leads stay via `ON DELETE SET NULL`), and writes a `user.deleted` audit entry. `user` was added to the audit entity union/labels.
- The Users page gets a destructive confirm dialog, a delete action column, mobile user cards, `key={user.id}`, and drops its own page padding because the admin layout already pads.
- User typing replaced the previous `any`s so the file lints clean.

**4. Mobile leads filters:**
- `FilterBar` now shows search plus a `Filters` button on mobile; the button opens a 2-column bottom sheet with sort and the page's selects, a safe-area footer and a backdrop. Desktop keeps the original inline row via `sm:contents`.
- `LeadFilters` selects are full-width in the sheet and auto-width on desktop; the saved-view pill row hides its scrollbar.
- The keyboard-shortcuts button is hidden below `sm` (no keyboard on phones).

**5. Notification bell:**
- `/api/admin/counts` additively returns `leadsNew` and `leadsOverdue` alongside the existing `leadsAttention` and `unreadContact`; `useAdminCounts` tracks all four.
- The bell dropdown is full-width under the header on mobile and an anchored 72-wide popover from `sm` up. The old "Leads needing attention → Today" link was replaced by two rows: New leads → `status=new`, Overdue follow-ups → `followUp=overdue` (explicit filter so the view is not empty). Both use `router.push`, so they work while already on `/admin/leads`.

**Files changed:**
- `app/sw.ts` — `NetworkOnly` admin/API rule, offline fallback guard
- `app/api/admin/auth/route.ts` — Redis config guard, `sameSite: 'lax'`
- `app/admin/login/page.tsx` — post-login cookie verification
- `lib/admin-fetch.ts` — 401 redirect loop guard
- `components/ui/PageTransition.tsx` — no keyed wrapper for `/admin`
- `app/globals.css` — 260ms page-enter easing
- **new** `lib/motion.ts` — shared motion tokens
- `app/dashboard/page.tsx` — shared fade, reduced-motion, stable first-render flag
- `components/property/ExploreClient.tsx` — shared fade/sheet transitions, reduced-motion
- `app/api/admin/users/route.ts` — `DELETE` handler + audit log
- `app/admin/users/page.tsx` — delete action, confirm dialog, mobile cards, typed users, padding
- `types/admin-audit.ts`, `lib/admin-audit.ts` — `user` audit entity + label
- `components/admin/ui/FilterBar.tsx` — mobile filter sheet
- `components/admin/leads/LeadFilters.tsx` — responsive selects, hidden pill scrollbar
- `app/admin/leads/page.tsx` — hide shortcuts button on mobile
- `app/api/admin/counts/route.ts` — additive `leadsNew` / `leadsOverdue`
- `hooks/useAdminCounts.ts` — new count fields
- `components/admin/AdminHeader.tsx` — responsive bell dropdown, correct destinations
- `eslint-suppressions.json` — removed the now-unused `any` suppressions for the typed Users page
- `journal.md` — this phase

**Verification:** `npm run typecheck`, `npm test` (19 files / 115 tests), `npm run check:no-emoji`, `npx eslint . --quiet` and `npm run build` pass. A webpack build confirms Serwist bundles `/sw.js` with the new rules. Manual real-device QA still pending: iOS Safari/Android Chrome login + refresh, admin navigation without shell fade, users delete on mobile, leads filter sheet, and bell navigation from both `/admin/leads` and other admin pages.

**Deploy notes:** confirm `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `ADMIN_PASSWORD` and `ADMIN_TOTP_SECRET` exist in the production/hosting environment (the AWS migration is an easy place to lose them). Existing users should clear site data once so the old service worker and its cached `/admin` pages are dropped; the new worker then takes over on the next visit.

---

## UI Fix Pass: Drawer, Mobile Headers, Kanban, Motion, Advisor Focus, Blog OG (7 November 2026)

**What I was trying to do:** Fix seven reported UI defects without touching API contracts, database schema or business logic: the lead drawer being clipped by the admin layout, mobile admin page headers, the Kanban "Drag to move" label, abrupt Dashboard/Explorer transitions, the Add-advisor input losing focus, and blog OG/Twitter images.

**1. Lead drawer fills the viewport** (`components/admin/ui/Drawer.tsx`)
- The shared `Drawer` now renders through `createPortal(..., document.body)` once mounted, so the admin layout's rounded/transformed/overflow container can no longer clip or offset it.
- Backdrop and panel both cover the full viewport: `fixed inset-0 z-[100]`, panel `absolute inset-y-0 right-0 h-dvh w-full ... md:max-w-xl`.
- Header and footer are `shrink-0`; the middle section is `min-h-0 flex-1 overflow-y-auto overscroll-contain`, so only the body scrolls. Safe-area padding was added to the header top and footer bottom.
- The focus/scroll-lock/Escape effect now depends only on `open`; the latest `onClose` lives in a ref, so inline handlers cannot re-run it.
- `Modal` moved to `z-[110]` and `ConfirmDialog` to `z-[120]` so dialogs opened from the lead drawer stay above it.

**2. Mobile admin headers** (`app/admin/projects`, `app/admin/blogs`, `app/admin/builders`)
- Headers now stack on mobile (`flex-col gap-4`) and switch to a row at `sm`.
- Primary links are `h-11 w-full justify-center whitespace-nowrap leading-none` on mobile and `sm:w-auto` on desktop; the icon is `shrink-0`. Description text can no longer run under the button.
- Users and Leads had no matching primary-action header, so they were left alone.

**3. Kanban card** (`components/admin/leads/LeadBoard.tsx`)
- Removed the dashed "Drag to move" button and the unused `GripVertical` import.
- dnd-kit `attributes`/`listeners` now sit on the card root with `cursor-grab active:cursor-grabbing select-none touch-manipulation`. The open button stops keydown propagation so Enter/Space still opens the lead instead of starting a keyboard drag.

**4. Dashboard and Explorer motion** (`app/globals.css`, `app/dashboard/page.tsx`, `components/property/ExploreClient.tsx`)
- Added `tab-in` (280ms), `fade-in` (220ms) and `drawer-in` (280ms) keyframes with `prefers-reduced-motion` overrides.
- Dashboard's result container gets `animate-tab-in`; card fades are staggered by `min(index, 8) * 40ms` after the first render.
- Explorer gets a `resultsAnimationKey` built from view mode, search, filters, sort and preference mode. The keyed results wrapper replays `animate-tab-in` on data changes, has `min-h-[55vh]` to stop the page collapsing, and deliberately excludes `visibleCount` so "Load more" does not re-animate the list.
- Neither page has a real tab strip; the existing skeleton heights were already matched, so no skeleton redesign was needed.

**5. Add-advisor focus** (`components/admin/ui/Modal.tsx`, `app/admin/settings/page.tsx`)
- Root cause: the dialog effect depended on `onClose`, which is an inline arrow in `AdvisorManager`. Every keystroke re-ran the effect, restored focus to the opener and then focused the close X.
- `Modal` now stores `onClose` in a ref and its effect depends only on `open`.
- Added an optional `initialFocusRef`; the advisor form passes a ref to the Name input, so it receives focus instead of the X.

**6. Blog OG/Twitter images** (`app/blogs/[slug]/page.tsx`, `public/og-default.png`)
- Metadata now resolves images in priority order: explicit `ogImage` -> `coverImage` -> `/og-default.png`.
- Relative image paths are expanded against `NEXT_PUBLIC_APP_URL` (or `https://propcinity.in`), `metadataBase` and `openGraph.url` are set, and both `openGraph.images` and `twitter.images` are always populated.
- Added a static 1200x630 `public/og-default.png` because the existing `/opengraph-image` route fails in dev with a Google Fonts buffer error. The default asset is branded black/orange and sets the "Propcinity" wordmark in Syne ExtraBold (800), matching the site's `--font-display`.

**Files changed**
- `components/admin/ui/Drawer.tsx`: portal, full-viewport layout, stable effect
- `components/admin/ui/Modal.tsx`: stable `onClose` ref, `initialFocusRef`, z-index
- `components/admin/ui/ConfirmDialog.tsx`: z-index above the drawer
- `app/admin/settings/page.tsx`: Name ref passed to the advisor modal
- `app/admin/projects/page.tsx`, `app/admin/blogs/page.tsx`, `app/admin/builders/page.tsx`: responsive headers
- `components/admin/leads/LeadBoard.tsx`: removed drag label, moved drag handlers to the card
- `components/property/ExploreClient.tsx`: keyed eased results transition
- `app/dashboard/page.tsx`: container entrance + staggered card fades
- `app/globals.css`: tab/fade/drawer motion tokens
- `app/blogs/[slug]/page.tsx`: absolute OG/Twitter image fallback chain
- `public/og-default.png` (new): 1200x630 Syne ExtraBold fallback
- `.tmp-gen-og.mjs` (temporary): one-off Satori renderer, deleted after use

**Verification:** `npm run typecheck`, `npm test` (19 files / 115 tests), `npx eslint . --quiet` and `npm run build` pass. Live smoke test on `/explore` and `/blogs` produced no console errors. The only seeded blog has an empty `ogImage` column and a `coverImage`, and its rendered `og:image` now equals that cover image, confirming the fallback. `public/og-default.png` serves as `image/png` at 1200x630. Full 390px admin flow still needs a logged-in device pass.

---

## Admin Scroll Freeze + Kanban Drop Latency (7-8 November 2026)

- **Admin scroll freeze:** a Chromium trace of `/admin/projects` showed a 759 ms main-thread task caused by Sentry Replay serialising every stylesheet (`stringifyRule` / `stringifyStylesheet` / `serializeElementNode`). `instrumentation-client.ts` now skips `replayIntegration` and sets both replay sample rates to 0 for `/admin`, while leaving Replay untouched on the public site. PostHog session recording was also active on admin (the `/s/` requests were present); it is not changed here and remains a follow-up if admin scrolling is still heavy on a consented browser.
- **Kanban drop latency:** `moveLead` in `app/admin/leads/page.tsx` now moves the card to the target column immediately, then sends the PATCH. It rolls back only when the same card is still at the optimistic status and the PATCH fails; success still triggers the normal list refresh.

**Verification:** `npm run typecheck`, `npx eslint . --quiet` and `npm test` (19 files / 115 tests) passed after these changes.

---

## Google Indexing Fix + Permanent Slug Hygiene (8 November 2026)

**What I was trying to do:** Stop published project pages from being reported as `noindex`, fix the `www` vs apex host mismatch, give every public page one correct canonical, keep the sitemap fresh without a deploy, and make sure a slug change can never silently kill an indexed URL again.

**Part 1 — indexing fixes**
- `app/robots.ts`: removed trailing slashes so `/dashboard` (not just `/dashboard/`) is disallowed. The list now comes from `PRIVATE_PATHS` in `lib/seo.ts`.
- Canonicals: removed the site-wide homepage canonical from `app/layout.tsx` (it was being inherited by `/blogs` and others), added it to `app/page.tsx` for `/` only, and added `/blogs` in `app/blogs/layout.tsx`.
- `app/sitemap.ts`: `revalidate = 3600`, and static entries now come from `PUBLIC_STATIC_PATHS` with per-path hints.
- `services/projects.ts`: `getProjectBySlug` now returns `null` only for `PGRST116` ("no rows"). Any other Supabase error is thrown, so `/projects/[slug]` returns a 5xx that Google retries instead of a 200 `noindex` "not found" page. The public detail API catches this and returns `503`.
- `next.config.ts`: permanent redirects from the old `-hinjewadi` project slugs Google still has to the current slugs. The four unknown current slugs are left as commented TODOs for the manual DB check.
- Hardcoded `https://propcinity.in` replaced with `canonicalUrl()` / `SITE_URL` in the project layout, blog JSON-LD and organization schema.
- 404 CTA now points to `/` instead of `/dashboard`; footer's Dashboard and AI Chat links are `rel="nofollow"`.

**Part 2 — make it permanent**
- `components/admin/ProjectForm.tsx`: the slug is auto-generated only for new projects. Renaming an existing project no longer changes its URL.
- New migration `supabase/migrations/20261107_slug_redirects.sql`: a `slug_redirects` table plus `record_slug_change()` triggers on `projects` and `blogs`. Old slugs are recorded, chains are collapsed (`A→B`, `B→C` becomes `A→C`), renames-back delete the stale redirect, and the table is publicly readable.
- New `services/slug-redirects.ts`: cookie-free lookup.
- `proxy.ts` now validates `/projects/<slug>` and `/blogs/<slug>` **before rendering** (short-lived in-memory cache, anon `projects_public`/`blogs` lookup, then `slug_redirects`). Unknown slug → real HTTP 404; renamed slug → real 308. Router prefetches skip the check, and infra errors fail open. The layout/page checks remain as a fallback. This was necessary because Next streams `notFound()` from a rendered page as HTTP 200 plus `<meta name="robots" content="noindex">` — the original layout-only fix still returned 200 in production.
- `app/blogs/[slug]/page.tsx` (via `services/slug-redirects`) redirects old blog slugs as a fallback when the proxy does not catch the request.
- Admin project `PUT` reads the old slug before updating and busts both old and new caches.
- Blog admin create/update/delete/status routes and the scheduled-publish cron now revalidate `/sitemap.xml` (and `/blogs` plus the published slugs).
- New `PUBLIC_STATIC_PATHS` / `PRIVATE_PATHS` / `NOINDEX_PATHS` lists in `lib/seo.ts`, consumed by robots, sitemap and the new `tests/seo-route-coverage.test.ts`. A new static `page.tsx` that is not classified now fails the test.

**Manual steps still required (not run from code):**
- Run `20261107_slug_redirects.sql` in the Supabase SQL editor (prod and staging).
- Fill the four commented redirect TODO lines in `next.config.ts` from `select slug from projects_public order by slug;`.
- Make `propcinity.in` the primary host and 308 `www` → apex (Vercel + ALB/CloudFront).
- Set `NEXT_PUBLIC_APP_URL=https://propcinity.in` in production.
- Submit the sitemap, validate the noindex fix and request indexing in Search Console.

**Verification:** `npm run typecheck`, `npx eslint . --quiet`, `npm test` (20 files / 117 tests) and `npm run build` pass. Production-build smoke test on `localhost:3000`: `/projects/vtp-volare` → 200 with one apex canonical and no `noindex` meta; `/projects/definitely-not-a-real-project` → real **404**; both old `-hinjewadi` URLs → **308** `/projects/vtp-volare`; `/blogs/definitely-not-a-real-blog` → real **404**; `/` and `/blogs` canonicals correct. The proxy also keeps the extra Supabase lookup off the hot path with a 60-second in-memory slug cache.

---

## Admin Overlay Offset + Revenue Loading + Breadcrumb Labels (11 November 2026)

**What was broken:** dialogs opened from the leads drawer sat 16px below the viewport top (their backdrop left the header strip uncovered and the panel was nudged off-centre), the revenue page blanked the whole admin shell behind the full-screen `PageLoader`, and the header breadcrumb on `/admin/revenue` and `/admin/team` read "Admin > Detail".

**Root cause:** `Modal` and `PageLoader` rendered their `fixed inset-0` overlays inline, inside page containers that use `space-y-*`. Those utilities add `margin-top` to every following sibling, so the fixed overlay inherited a top margin (16-20px) and no longer covered the viewport. The breadcrumb bug was the `SEGMENT_LABELS` map missing the newer `revenue` and `team` routes (and `analytics` / `preview`).

**Changes**
- `components/admin/ui/Modal.tsx`: portal to `document.body` (same mounted pattern as `Drawer`), so `space-y-*` margins or ancestor transforms cannot offset it. Escape/focus/scroll-lock behaviour is unchanged.
- `components/ui/PageLoader.tsx`: portal to `document.body` for full-viewport coverage.
- `app/admin/revenue/page.tsx`: replaced the full-screen loader with an in-page skeleton so the sidebar and header stay visible; range switches show an "Updating…" status; added a "Try again" action; guarded stale aborted requests with an `active` flag.
- `lib/admin-breadcrumbs.ts` (new): moved `SEGMENT_LABELS` + `buildBreadcrumbs` out of `AdminHeader`; added `revenue`, `team`, `analytics`, `preview` and `login`.
- `components/admin/AdminHeader.tsx`: consumes the shared breadcrumb helpers.
- `tests/admin-breadcrumbs.test.ts` (new): scans every `app/admin/**/page.tsx` and fails when a static route segment has no label, plus asserts the revenue/team/analytics crumbs.

**Verification:** `npm run typecheck`, `npx eslint … --quiet`, `npm test` (46 files / 259 tests), `npx playwright test` (4 smoke tests) and `npm run build` pass. In the browser, the status dialog overlay now measures `top: 0, height: 100vh` with a `body` parent, Escape closes only the dialog and leaves the drawer open, closing the drawer restores `body` scroll, the revenue breadcrumb reads "Revenue", and the route shows the skeleton instead of "Analyzing Data".

---

## Revenue / Commission Removal (12 November 2026)

**What changed:** removed the revenue reporting feature and per-project commission rules as one change set. The lead closing flow and `leads.closed_value` remain; only the helper text under the final deal value changed.

- Deleted `app/admin/revenue/page.tsx`, `app/api/admin/revenue/route.ts`, `services/revenue.ts`, `types/revenue.ts`, `lib/commission.ts` and `tests/commission.test.ts` (including the empty route directories).
- `components/admin/Sidebar.tsx`: dropped the Revenue link and its now-unused `IndianRupee` import.
- `components/admin/leads/StatusDialog.tsx`: helper text now reads "The final agreed deal value."
- `components/admin/ProjectForm.tsx`: removed the commission rate / tier threshold / tier rate inputs, save-payload keys and clone-reset keys.
- `lib/project-schema.ts`, `services/projects.ts`, `types/project.ts`, `app/admin/projects/[id]/edit/page.tsx`: removed all `commission_*` / `commission*` fields, mappings and row typing.
- `lib/admin-breadcrumbs.ts` + tests: dropped the `/admin/revenue` label and assertion.
- `docs/schema-reference.sql`: removed commission from the documented `projects` table and `projects_public` notes.
- `supabase/migrations/20261112140000_remove_revenue_commission.sql` (new, manual): pre-check queries, drop the three project columns/constraints, drop the revenue-only `leads_closed_won_value_idx`, and delete only the `commission_default` admin setting. `leads.closed_value`, the `admin_settings` table and the historical migrations are untouched.

**Verification:** `npx tsc --noEmit`, `npx vitest run` (45 files / 252 tests), `npx eslint . --quiet` and `npm run build` pass. The build route table no longer lists `/admin/revenue` or `/api/admin/revenue`. `lib/project-schema.ts` is a plain `z.object`, so stale clients sending `commission_*` are silently stripped (no 400) rather than rejected.

**Migration applied (12 November 2026):** the cleanup migration was run manually after the removal code landed — the two pre-check queries plus the drops/delete. Post-run checks against the live database: `select commission_rate from projects` returns `42703 column "projects.commission_rate" does not exist`, `leads.closed_value` still reads normally, and `admin_settings` has no `commission_default` row. `leads.closed_value`, its constraint and the `admin_settings` table remain in place.

---

## Self-hosted fonts — hermetic builds (12 November 2026)

**What was broken:** `npm run build` failed intermittently in CI with `Turbopack build failed with 20 errors` and `next/font/google queries have exactly one entry` from `NextFontGoogleFontFileReplacer`, always on `plus_jakarta_sans_<hash>.module.css`. The same commit built cleanly locally, so it read as a flake.

**Root cause:** `next/font/google` fetches `fonts.googleapis.com/css2` during the build. Google occasionally answers with extensionless `/l/font?kit=…&skey=…&v=…` URLs instead of `/s/…/*.woff2`; Turbopack passes the serialised font options through its query parser, the `&` splits them, and the "exactly one entry" assertion fails. Webpack fails on the same responses differently. The fetch is a 200, so Next's built-in retry never runs (vercel/next.js#99114).

**Changes**
- `app/fonts/` (new): four self-hosted variable woff2 files — `syne-latin`, `syne-latin-ext` (wght 700–800) and `plus-jakarta-sans-latin`, `plus-jakarta-sans-latin-ext` (wght 400–800). Google serves one variable file per subset, so ranges replace per-weight duplicates.
- `app/layout.tsx`: `next/font/google` replaced with four `next/font/local` faces; only the latin faces preload. `adjustFontFallback: false` on all four so the metric-matched Arial does not sit between the latin and latin-ext families (the known `next/font/local` subset pitfall).
- `app/globals.css`: `--font-body` and `--font-display` are now explicit stacks — latin face, latin-ext face, then Inter/system — so `₹` and other extended glyphs use the real typeface. The `body`/heading rules use the variables directly.
- `tailwind.config.ts`: `fontFamily.display` / `fontFamily.sans` point at the variables only; the stack lives in one place.

**Verification:** cold build (`rm -rf .next`) compiles and prerenders 109/109 pages with `✓ Compiled successfully`, no Google Fonts request and no `next/font` errors; `npx tsc --noEmit`, `npx eslint . --quiet` and `npx vitest run` (45 files / 252 tests) pass. In the browser, `body` resolves to `jakartaLatin, jakartaLatinExt, Inter, system-ui, sans-serif`, headings to `syneLatin, syneLatinExt, …`, all four faces report `loaded`, and the page makes zero requests to `fonts.gstatic.com` / `fonts.googleapis.com`. `₹` renders normally.

**Still fetches Google at build time:** `app/icon.tsx`, `app/apple-icon.tsx` and `app/opengraph-image.tsx` pull a tiny Syne subset (`text=PC`) for Satori's `ImageResponse`. That is a separate path with its own regex/error mode and was left unchanged; it succeeded in every run observed.

---

## Lifecycle & State-Machine Hardening (16–18 November 2026)

**What I was trying to do:** Close a batch of 18 lifecycle and state-machine defects where the database, the API and the UI disagreed about what could happen next. The recurring pattern was a write that looked successful locally but left a lead, project, blog, quota or cache in a state another screen could not explain. The pass deliberately kept public response shapes unchanged and added tests only for the pure decision logic.

### Lead transitions and conflict safety

- Extracted the shared status lists into `lib/lead-status.ts` (`ACTIVE_STATUSES`, `CLOSED_STATUSES`, `isClosedStatus`); `lib/lead-crm.ts` re-exports them so existing imports keep working, and `lib/lead-consultation.ts` can use them without a circular import.
- Added `assertTransition`, `derivedFieldsForStatus`, `impliesContact`, `LeadConflictError` and `LeadTransitionError` to `lib/lead-crm.ts`. Active → active and active → closed are free. A closed lead can only be reopened to `contacted` (or switched between closed states). Leaving `closed_won` clears `closed_value`; `lost_reason` survives only on `closed_lost` / `rejected`; closing clears `next_follow_up_at`.
- Lead and consultation writes now use optimistic concurrency (`.eq('status', currentStatus)`) and a zero-row result raises `LeadConflictError`. The lead and consultation routes map that to **409** and illegal transitions to **400** instead of a generic 500.
- `first_contacted_at` is set only for statuses that imply a human reached the buyer — not for `new`, `rejected` or `closed_lost`.
- Bulk status changes validate each selected lead, skip illegal transitions instead of failing the whole batch, only update rows whose status actually changes, and report the number really updated. Lead counts and the "active consultations" filter now exclude cancelled and closed records.

### Consultations

- `planConsultationAction` refuses to reschedule a closed lead and refuses to cancel an already-cancelled consultation.
- Cancelling a `site_visit_scheduled` visit moves the lead back to `contacted` and clears `site_visit_at`; the original date stays in the activity metadata. Rescheduling a `new` or `contacted` lead promotes it to `site_visit_scheduled`.
- `isActiveConsultation` returns false for closed leads as well as cancelled ones.

### Cold leads and qualification

- The cold-lead budget fields accept `null` from the onboarding form. Cold lead lookup is now a deterministic newest-first query instead of `.maybeSingle()`, which could throw when old duplicates existed. On a 23505 unique violation the route fetches the winning row instead of returning `{ blocked: true }` with no usable id.
- Qualification now pre-checks the same user + project and returns **409** before doing any work. Upgrading a cold lead no longer resets an already-worked lead's status or follow-up; it reopens only `closed_lost` / `rejected` cold leads, inserts an upgrade activity, and maps a 23505 on the upgrade path to the same 409.
- Onboarding no longer creates the cold lead if the profile/intent write failed, stores the completion flag only after the profile upsert succeeds, and logs rejected cold-lead responses. `UserIntentForm` sends `undefined` (not `null`) for an open-ended maximum budget.
- New `20261116120200_lead_integrity.sql` cleans impossible rows first, adds `NOT VALID` + `VALIDATE` checks for status, closed value, and cancelled-but-scheduled combinations, de-duplicates cold leads (keeps the newest per user) and adds the partial unique index that the 23505 handling depends on.

### Scheduled publishing

- Project form: "Save draft" on an existing project no longer changes its live/offline flag, and `publish_at` is only written when Publish is pressed. The project list toggle now clears `publish_at` on both publish and unpublish, so the cron can never republish something an admin just took offline.
- New migration replaces `publish_due_projects()` and clears `publish_at` when it flips a project live.
- Blog dates moved into `lib/blog-dates.ts` with tests: editing a published post keeps its original `published_at`, drafts keep publication history, non-scheduled posts clear `scheduled_at`, and `blogSchema.superRefine` requires a future schedule date. The status toggle refuses "scheduled" without a future date and the route returns **400** for that case.
- New `publish_due_blogs()` migration publishes at `scheduled_at` (copying it into `published_at` and clearing `scheduled_at`). The cron now calls the RPC instead of stamping `now()`, so a blog scheduled for 09:00 is not silently published at 03:00.

### AI chat quota

- `reserveChat` uses Redis `INCR` + `EXPIRE` to atomically claim one daily slot and `DECR` when over the limit; `releaseChat` runs in `finally` when the request fails before an answer is committed. Cached answers still consume one slot, matching what the user sees.
- The route returns `code: 'daily_limit'` and `remainingToday: 0`; the chat page renders the real limit message as an assistant bubble instead of a generic 429 string.
- Clear-history now only clears the UI after the DELETE succeeds; on failure it restores the previous messages and shows an error toast.

### Auth, onboarding and session hygiene

- `storeSessionToken` returns a boolean, and login responds **503** instead of issuing a cookie that the edge can never validate when Redis is missing or throws. The token id is no longer logged, the cookie is `sameSite: 'strict'`, and edge validation fails closed in production.
- `useGuestMode` keeps the local onboarding flag on transient auth/DB errors and clears it only on a confirmed sign-out, so a flaky request cannot throw a completed user back to guest mode.
- The old `/api/onboarding/complete` cookie endpoint and `lib/onboarding-cookie.ts` were deleted; onboarding writes the local flag only after the server accepts the profile, and stays on the form with an error toast if it does not.
- Sign-out clears every registered resource cache plus `propcinity_ai_chat_cache` and `financeProfile`, so one user's AI chat or finance answers cannot survive into the next session.
- Contact status updates are Zod/UUID validated, auto-"read" can no longer downgrade a `replied` message, and a failure to update the status after the reply email was sent is logged rather than swallowed.

### Cloud sync, PWA and the slug cache

- `pushIntent` / `pushPicks` return `Promise<boolean>` and report `'none'` on failure instead of claiming `'pushed'`; remote intent adoption preserves local-only `name` / `phone` / `email` keys.
- The PWA install prompt always captures `beforeinstallprompt` so manual install keeps working; the dismissal cooldown only hides the banner. Dismissal is recorded only when `userChoice.outcome === 'dismissed'`, and `appinstalled` hides the banner.
- The proxy caches a "missing" project/blog slug for only 5 seconds, so a freshly published page does not 404 for a full minute.
- The qualification sheet uses a ref-managed close timer, cleans it up on unmount, resets a stale success screen when reopened for another project, and no longer overwrites a prefilled value the user already changed.

### Migrations added (not applied)

- `20261116120000_publish_due_projects_clear_schedule.sql`
- `20261116120100_publish_due_blogs.sql`
- `20261116120200_lead_integrity.sql`

**Verification:** `npm run typecheck`, `npx eslint . --quiet` and `npm test` (46 files / 268 tests) pass. New and extended tests: `tests/lead-transitions.test.ts`, `tests/lead-consultation.test.ts`, `tests/blog-dates.test.ts`.

---

## Mobile Kanban: Press-and-Hold Drag (18 November 2026)

**What was wrong:** the lead board used a `PointerSensor` with an 8px activation distance while sitting inside a `snap-x overflow-x-auto` container. On a phone the browser treats the first movement as a horizontal scroll gesture, cancels the pointer stream, and the card never lifts cleanly — so cards felt stuck, and fast swipes over cards made the board feel laggy.

**Changes**

- Replaced `PointerSensor` with `MouseSensor` (6px) for mouse and `TouchSensor` with `{ delay: 180, tolerance: 8 }` for touch, plus `KeyboardSensor`. A quick swipe now scrolls; a press-and-hold starts a drag.
- `collisionDetection` prefers `pointerWithin` (the column under the finger) and falls back to `closestCorners` for keyboard drags.
- The board disables scroll snapping while a drag is active (`snap-none`) and uses `overscroll-x-contain`, so dnd-kit auto-scroll no longer fights CSS snap or triggers back-swipe navigation.
- A long press that becomes a drag no longer opens the lead drawer afterwards: clicks are suppressed for 300ms after drag end, and the native long-press context menu / callout is blocked on cards.
- `BoardCard` and `BoardCardContent` are memoized, the drag overlay skips the drop animation, and its width is capped at `min(17rem, 100vw - 2rem)`.
- The hint text now says "On touch, press and hold a card, then drag."

**Verification:** `npm run typecheck`, `npx eslint . --quiet` and `npm test` (46 files / 268 tests) pass. Real-device QA is still needed — see the open items below.

---

## Current Open Items (18 November 2026)

> This list supersedes the "What Remains (As of 20 September 2026)" section above. It covers the unshipped database work from this batch plus the known product and QA gaps that are still open.

### Deploy / database (must happen in this order)

1. **Back up or merge duplicate cold leads before applying `20261116120200_lead_integrity.sql`.** The migration deletes every cold lead except the newest per user. Export the rows first if anyone worked the older leads.
2. Apply the three new migrations in order:
   - `20261116120000_publish_due_projects_clear_schedule.sql`
   - `20261116120100_publish_due_blogs.sql`
   - `20261116120200_lead_integrity.sql`
3. Confirm the older manual migrations are actually present in production. Journals previously flagged these as manual steps: `20261029120000_user_dashboard_picks.sql`, `20261102120000_lead_crm.sql`, `20261103120000_dashboard_stats.sql`, `20261104120000_admin_audit_log.sql`, `20261105120000_backfill_new_lead_followups.sql` and `20261107120000_slug_redirects.sql`. `20261112140000_remove_revenue_commission.sql` was already applied and verified.
4. Confirm `publish_due_projects()` and `publish_due_blogs()` exist after the deploy, then confirm both Vercel crons still call `/api/cron/publish-projects` and `/api/cron/publish-blogs`. Both remain daily at 03:00 UTC, so a scheduled project/blog can still go live up to 24 hours late; move to a more frequent schedule if exact-time publishing matters.
5. Confirm production env vars: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `ADMIN_PASSWORD`, `ADMIN_TOTP_SECRET`, the Supabase service-role key and `NEXT_PUBLIC_APP_URL`. Admin login now fails closed in production without Redis.
6. Re-test admin login on mobile after the `sameSite: 'strict'` change: login, refresh and navigate between admin pages on iOS Safari and Android Chrome.
7. Purge any `blogs:*` and `projects:*` Redis keys if old scheduled state needs to disappear immediately (normal TTLs still apply).
8. Existing PWA users should clear site data once so the old service worker cache rules are replaced; the new worker takes over on the next visit.

### Code and product gaps

- **Per-item cloud merge is still missing.** `reconcileIntent` gained field-level adoption for local-only keys, but `user_dashboard_picks` still resolves conflicts by newest timestamp, so two devices editing different projects at once can lose one side's add/remove. This was intentionally left as a separate design task.
- **Status UI does not reflect the new transition rules.** A closed lead may only reopen to `contacted`, but `StatusDialog` still lists `new` and the other active stages. The drawer surfaces the returned 400 message, but the options should be filtered (or the dialog should explain why some are unavailable). Bulk status changes silently skip illegal transitions and only report the count updated.
- **Cloud sync reset and saved projects remain local-only.** Profile → Preferences "Reset" removes the local intent, but CloudSync re-adopts the remote row until the reset writes a tombstone or clears the server copy. Saved projects are still per-device.
- **Kanban needs real-device QA.** Verify press-and-hold drag, horizontal scrolling between columns, auto-scroll while dragging near an edge, no accidental drawer open after a drag, and snap restoring after a drop on iOS Safari and Android Chrome. A full 100-lead board may still be heavy on low-end phones; reducing the board page size or virtualising off-screen columns is the next lever. Pen/stylus drag is not supported now that the board uses `MouseSensor` + `TouchSensor` rather than `PointerSensor`.
- **No automated component tests for `LeadBoard`.** The repo has pure-function tests only; the drag/scroll interaction is covered by manual QA.
- **AI chat still has a hardcoded Pune location keyword list.** It works, but a database lookup or embedding search would scale better; prompt and match tuning also continue.
- **Generic error messages remain in routes outside this pass.** AI chat, leads and contact now surface more detail; other admin/public routes still collapse infrastructure failures into "something went wrong".
- **Admin performance follow-up:** Sentry Replay is disabled on `/admin`, but PostHog session recording was still active on admin at the time of the earlier trace. Re-check admin scrolling on a consented browser.
- **Build-time Google Fonts:** `app/icon.tsx`, `app/apple-icon.tsx` and `app/opengraph-image.tsx` still fetch a tiny Syne subset for Satori. They succeeded in every observed run, but they are the remaining non-hermetic build path.
- **Slug redirect TODO:** `next.config.ts` still has four commented redirects waiting for current slugs from `select slug from projects_public order by slug;`, plus a duplicate "everland"/"everlyn" confirmation. The apex-vs-www primary host, `NEXT_PUBLIC_APP_URL` and Search Console resubmission from the 8 November phase are also still deployment steps, not code.
- **CSP:** `next.config.ts` still allows `'unsafe-inline'`; the nonce-based policy remains a post-launch TODO.

### Suggested manual QA for this batch

- Cold lead → qualification upgrade on the same project (expect 409), on a different project (expect upgrade + activity), and on a lead already worked by an admin (status and follow-up must survive).
- Close a lead, try to reopen it to `new` (expect a clear 400) and to `contacted` (expect success).
- Bulk-update a mixed selection that includes closed leads (illegal rows should be skipped, count should match what changed).
- Edit a published blog and confirm `published_at` does not change; schedule a future post and confirm the cron publishes at the scheduled time once the SQL is applied.
- Save a draft on a live project (must stay live), publish a scheduled project, then unpublish it and confirm the cron does not republish it.
- Exhaust the AI daily quota and confirm the 429 message is rendered as an assistant bubble; fail the clear-history request and confirm the messages return with an error toast.

---

## 19 December 2026 — Home-loan & finance layer (`prdv1-finance`)

Implemented the buyer-side home-loan and finance layer across Phases 1–7:
- **Phase 1**: Pure finance engine (`lib/finance-engine.ts`), v2 localStorage profile store (`lib/finance-profile.ts`), coarse consent snapshot (`lib/finance-snapshot.ts`), loan product schema (`lib/loan-product-schema.ts`), and fixed the `/compare` EMI LTV mismatch to use `ltvForPrice`.
- **Phase 2**: `banks` and `loan_products` tables with public-read-only RLS, Redis-cached `services/loan-products.ts` and `GET /api/loan-products`, admin CRUD routes (`/api/admin/banks`, `/api/admin/loan-products`), and `/admin/banks` manager with 45-day stale rate warnings.
- **Phase 3**: Lazy-loaded project page **Finance** tab (`components/property/FinanceTab.tsx`) with toggleable horizontal Top 3–5 bank loan options comparison cards, RERA risk flags shared with the RERA tab, `#bank-approvals -> #finance` hash alias, guest gating, and shared profile sync with `CostOfOwnershipPanel`.
- **Phase 4**: Personal **"Your finances"** comparison rows (`lib/compare-finance.ts`) and inline collapsible `FinanceProfileForm` on `/compare`.
- **Phase 5**: Public `/loans` hub (`/loans`, `/loans/affordability`, `/loans/emi-calculator`, `/loans/compare`, `/loans/guides`) with canonical metadata, sitemap, `llms.txt`, and header/footer navigation.
- **Phase 6**: Explicit opt-in finance summary consent on `/api/leads/qualify` and `/api/leads/callback` (`.strict()` schema + DB check constraint), lead sheet consent checkboxes, in-house **"Finance summary"** card in `LeadDrawer`, Privacy Policy updates, `finance_summary_shared` PostHog event (no financial values), and automatic scrubbing on account deletion.
- **Phase 7**: Edge-case unit tests, Playwright `/loans` and project Finance specs, empty-product warning log on `/api/loan-products`, accessibility verification, and `README.md` Finance documentation.

### Migrations to apply in Supabase (in order)

1. `supabase/migrations/20261213120000_loan_products.sql` — creates `banks` and `loan_products` tables, indexes, and public active-row SELECT RLS policies (applied during Phase 2; verify in production before deploy).
2. `supabase/migrations/20261213120100_lead_finance_snapshot.sql` — adds `leads.finance_snapshot`, `leads.finance_consent_at`, `leads_finance_snapshot_requires_consent` check constraint, and updates `delete_user_data()` to scrub both columns on account deletion.
3. `supabase/migrations/20261219120000_rera_dossiers.sql` — creates `rera_dossiers` (public read-only RLS) and `rera_dossier_snapshots` (service-role only) for weekly MahaRERA dossier ingestion, automated weekly diff changelogs, and the standalone RERA Dossier project section.

### Weekly MahaRERA Dossier Integration (19 December 2026)

- **Ported pure TypeScript MahaRERA core (`lib/rera/*`)**: `types.ts`, `format.ts`, `dom-normalizer.ts`, `mahacriti-normalizer.ts`, `capture-format.ts`, and `snapshot-diff.ts` (zero Go runtime, zero new dependencies, no fake sample data).
- **Supabase storage & service (`services/rera-dossiers.ts`)**: public cookie-free cached reads (`getReraDossier`, `getReraDossiersByIds`) and service-role admin ingestion (`adminIngestReraCapture`) with out-of-order snapshot protection and automatic weekly diffing.
- **Public & Admin APIs**: `GET /api/rera-dossiers?ids=...`, `GET/DELETE /api/admin/rera`, and `POST /api/admin/rera/ingest` (accepts admin session cookie OR `Authorization: Bearer <RERA_INGEST_TOKEN>` for weekly CLI pushes).
- **Admin weekly sync UI (`/admin/rera`)**: tracks every project's RERA IDs with 7-day freshness badges (`Fresh`, `Due (>7d)`, `Missing`), multi-file capture JSON upload, and copyable weekly CLI ingest snippet.
- **3-Section Project Page (`components/property/ProjectDetailClient.tsx` + `ReraSection.tsx`)**: removed `RERA` from the top Project Details tab bar and mounted a standalone full-width **RERA Registration & Statutory Dossier** section (`#section-rera`) below **Home Loan & Finance** (`#section-finance`), with QR codes, phase switcher, RERA loan risk bridge, and 9 horizontal dossier tabs.

### Pre-launch checklist (VERIFY before going live)

1. **Verify `COST_DEFAULTS` in `lib/cost-of-ownership.ts`**:
   - `stampDutyPct` (currently `7%` combined stamp duty + metro cess + local body tax — verify against current Maharashtra IGR rules)
   - `registrationCap` (currently `₹30,000` — verify)
   - `affordableCarpetCapSqft` (currently `645` sq ft / ~60 sq m — verify city metro classification)
   - `gstStandardPct` (`5%`), `gstAffordablePct` (`1%`), `affordablePriceCap` (`₹45L`), `legalAndOtherPct` (`0.5%`), `maintenanceFallbackPerSqft` (`₹3/sq ft/month`)
2. **Verify `FINANCE_DEFAULTS` in `lib/finance-engine.ts`**:
   - `foirByBand` (`excellent: 0.50`, `good: 0.45`, `fair: 0.40`, `poor: 0`, `unknown: 0.45`)
   - `maxAgeAtMaturity` (`salaried: 60`, `self_employed: 65`), `minAge` (`21`), `maxTenureYears` (`30`)
   - `processingFeeGstPct` (`18%`), `holdingYears` (`7`), `tightBufferPct` (`3%`)
3. **Load real bank rates in `/admin/banks`**:
   - Add verified banks, aliases matching project `bank_approvals`, credit-band rates, fees, caps, `source_url`, and current `rate_as_of` dates. No rates are seeded in code or migrations.
   - Set up a recurring ops cadence (<45 days) to review and refresh rates so stale badges do not accumulate.
4. **Review disclaimers, privacy copy, and in-house lead policy**:
   - Confirm estimate disclaimers on Finance tab, `/loans/*`, and `CostOfOwnershipPanel` match legal counsel's wording (estimates only, not a bank sanction or tax/legal advice).
   - Confirm `app/privacy-policy/page.tsx` optional finance summary copy matches actual retention and erasure SOPs.
   - Re-verify that `leads.finance_snapshot` remains strictly in-house (never forwarded to banks or third-party agents without a separate regulatory and consent review).
5. **Confirm both migrations in production** and run a quick live smoke test on `/admin/banks`, `/api/loan-products`, `/loans`, `/compare`, and a project Finance tab.

---

*Last updated: 19 December 2026.*
