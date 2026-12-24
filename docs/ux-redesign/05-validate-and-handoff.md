# Propcinity UX Redesign — Phase 8: Validate & Hand Off (Appendix D)

---

## 1. Usability Validation Plan (Tests to Run — Not Yet Collected)

> **Evidence notice:** All tasks, metrics, and recording sheets below are **planned validation tests to run before production rollout**. No participant sessions have been conducted and no usability scores or quotes have been collected.

### 1.1 Recruiting & Cohort Plan
Recruit **5 participants per main user group** (15 participants total), balanced across mobile (`360–393px` iOS/Android) and desktop (`1280–1440px`):
1. **Group A — First-Time Family Homebuyers (n = 5):** Actively searching for a 2–3 BHK in Pune within the next 12 months; at least 3 testing on mobile.
2. **Group B — Finance-Led Upgraders (n = 5):** Planning a home loan of ₹60L–₹1.8Cr; currently comparing bank offers or upgrading from an existing home; at least 3 testing on mobile.
3. **Group C — Analytical Investors / Remote Evaluators (n = 5):** Comparing 2+ Pune micro-markets (e.g., Baner/Wakad vs. Kharadi/Hinjawadi); desktop-primary.

### 1.2 Moderator Script & 5 Realistic Tasks
*Session length: 35–45 minutes per participant. Think-aloud protocol. Moderator never hints or leads.*

- **Warm-up (3 min):** *"Tell me about the last time you researched residential projects online. What made you trust or close a site?"*
- **Task 1 — Progressive Brief to First Scored Match (Flow 1):**
  - *Prompt:* "Imagine you're looking for a 3 BHK apartment in Baner or Wakad between ₹1 Cr and ₹1.65 Cr for your family, moving in 1–2 years. Start from the home page and find your highest-matched project."
  - *Target success:* Completes 3-step `/brief` without forced sign-up, lands on `/explore` sorted by Match %, opens top project.
- **Task 2 — Evaluate One Project End-to-End (Flow 2):**
  - *Prompt:* "You're considering this project seriously. Check its 3 BHK carpet area and estimated monthly EMI, check if there are any MahaRERA complaints or trade-offs, and copy a link to share with your partner."
  - *Target success:* Uses the 5 unified tabs (`Overview & Fit`, `Pricing & Loan`, `RERA & Builder`) without getting lost; successfully triggers Share/Copy link.
- **Task 3 — Shortlist, Undo & Side-by-Side Compare (Flow 2):**
  - *Prompt:* "Save two projects you like, remove one by mistake and bring it back, then compare at least two projects side by side focusing only on where they differ."
  - *Target success:* Uses Bookmark toggle, recovers removed project via toast `Undo`, opens `/compare`, enables `Show differences only`.
- **Task 4 — Mobile Home-Loan Affordability to Budgeted Homes (Flow 3, mobile priority):**
  - *Prompt:* "Without creating an account, check how much home budget your monthly income supports and see which banks have the lowest 7-year cost — then browse projects inside that budget."
  - *Target success:* Finds `Loans` directly in Mobile BottomNav, switches to `Affordability`, inspects bank offers + rate-freshness dates, clicks `Browse homes in this budget`.
- **Task 5 — Book Advisor Call & Update Brief (Flows 3 & 4):**
  - *Prompt:* "You want to talk to a Propcinity advisor about your top project without sharing your exact salary. Request a callback for the evening slot. Afterward, go to your account and check where you would edit your budget or reset your brief."
  - *Target success:* Completes 1-step `AdvisorSheet` (understands optional rounded finance summary checkbox), notices inline validation if phone is mistyped, navigates to `/account` and locates `Edit buyer brief` and `Reset brief` (with confirmation dialog).

### 1.3 Recording Sheet Template (Capture Per Participant)

| Participant ID | Group (A/B/C) | Device (Mob/Desk) | Task # | Success (Pass / Partial / Fail) | Time on Task (sec) | Errors / Missteps | Post-Task Ease (1–5) | Verbatim Comments |
|---|---|---|---|---|---|---|---|---|
| P01 *(uncollected)* | — | — | T1–T5 | — | — | — | — | — |

### 1.4 Live Accessibility Verification Checklist (Required Before Release)
Because static code review cannot confirm every WCAG 2.2 AA runtime criterion, run these checks on the staging build:
- [ ] **Automated scan:** Run axe-core / Playwright accessibility audit across all 12 buyer routes in both **Light** and **Dark** themes.
- [ ] **Contrast over real photography:** Verify `>= 4.5:1` contrast on `ProjectCard` titles, `RERA verified` pill, and gallery controls over bright/skyline project photos.
- [ ] **Keyboard-only pass:** Complete Tasks 1–5 using only `Tab`, `Shift+Tab`, `Enter`, `Space`, `Arrow` keys, and `Esc`; confirm skip link works on first `Tab`, focus traps inside `AdvisorSheet` & `CookieBanner` modal, and focus returns to trigger on close.
- [ ] **Screen reader pass:** Verify VoiceOver (iOS Safari) and NVDA (Windows Chrome) announce Match % scores, `aria-live` filter counts, inline form errors (`aria-invalid` + `aria-describedby`), and `Compare` table headers (`<th scope="row|col">`).
- [ ] **Mobile ergonomics:** Verify at `360px` width that keyboard open state (`interactiveWidget: resizes-content`) never obscures active inputs or primary submit buttons in `/brief` and `AdvisorSheet`.

---

## 2. Measurement & Baseline Metrics Plan

Take a **14-day pre-release baseline** in PostHog and support logs before shipping the redesign, then measure post-release across identical cohorts:

| Metric | Definition / Event | Why It Matters |
|---|---|---|
| **Task Success (Brief Completion)** | `%` of sessions starting `/brief` (prev. `/onboarding`) that reach scored Explore results | Validates cutting 8 post-auth steps -> 3 guest-first steps (`AUD-05`, `AUD-06`) |
| **Time on Task (Time to First Scored Match)** | Median seconds from landing on `/` to viewing first Match % scored project | Core north-star for fast time-to-value |
| **Drop-off Per Step** | Funnel drop-off at `/` -> `/brief` S1 -> S2 -> S3 -> `/explore` -> `/projects/[slug]` -> `AdvisorSheet` submit | Pinpoints exact friction regressions |
| **Explore & Compare Depth** | `%` of Explore sessions applying >= 1 filter/sort; `%` of Shortlist sessions opening `/compare` | Validates unlocking guest filters (`AUD-05`) and unified Shortlist (`AUD-09`) |
| **Mobile Loans Discovery** | `%` of mobile sessions visiting `/loans/*` | Validates adding `Loans` to Mobile `BottomNav` (`AUD-03`) |
| **Lead Conversion & Quality** | `AdvisorSheet` open -> submit rate, validation error rate, duplicate 409 rate, and advisor-verified lead quality | Validates 1-step consultation sheet (`AUD-10`) without hurting qualification quality |
| **Support Tickets / Friction Signals** | Monthly tickets mentioning login loop, wrong edit screen, missing loans on mobile, or broker spam concern | Direct measure of resolved Severity-4 defects (`AUD-01`, `AUD-02`, `AUD-04`) |

---

## 3. Engineering Handoff Package

### 3.1 Deliverable Index
1. **Discovery & Ranked UX Audit (Phases 1–2):** [01-discover-and-audit.md](file:///d:/Propcinity/docs/ux-redesign/01-discover-and-audit.md) — 31 buyer routes + 17 admin routes inventoried, 5 strengths to keep, 21 ranked findings (`AUD-01`–`AUD-21`).
2. **Users, IA, Old-to-New Mapping & Low-Fi Wireframes (Phases 3–5):** [02-users-ia-and-flows.md](file:///d:/Propcinity/docs/ux-redesign/02-users-ia-and-flows.md) — 3 JTBD personas, friction map, sitemap, mobile/desktop navigation model, full route/feature mapping, and wireframes.
3. **Design System & Tokens (Phase 6):**
   - Specification & 10-component 7-state matrix: [03-design-system.md](file:///d:/Propcinity/docs/ux-redesign/03-design-system.md)
   - CSS Custom Properties (Light + Dark): [tokens.css](file:///d:/Propcinity/docs/ux-redesign/tokens.css)
   - JSON Design Tokens: [tokens.json](file:///d:/Propcinity/docs/ux-redesign/tokens.json)
4. **High-Fidelity Screen Specs (Phase 7a):** [04-screen-specs.md](file:///d:/Propcinity/docs/ux-redesign/04-screen-specs.md) — 12 buyer screens in 3 batches with tracker table, all 8 states, microcopy, and accessibility specs.
5. **Clickable Responsive HTML Prototype (Phase 7b):** [index.html](file:///d:/Propcinity/docs/ux-redesign/prototype/index.html) — self-contained prototype using Phase 6 tokens (Light + Dark, `360px`–`1440px`, interactive flows + state simulator).
   - **Automated Prototype QA (Observed via Playwright):** 38/38 checks passed across both `360×800` mobile and `1440×900` desktop viewports with `0` console/page errors and `0` horizontal overflow across Home, 3-step Brief, Explore, all 5 Project Dossier tabs, 1-step Advisor Sheet (inline phone validation + submit), Shortlist, Compare, Loans (EMI + Affordability), AI Advisor, Account, Light/Dark theme switch, and Cookie modal Cancel. Zero-emoji check (`scripts/check-no-emoji.mjs`) also passed.

### 3.2 Recommended Engineering Rollout Sequence (Next.js 16 App Router)

| Sprint / PR | Scope & Files Affected | Audit IDs Resolved |
|---|---|---|
| **PR 1 — P0 Blocker Fixes (Quick Wins)** | Fix `/profile` `?step=` links (`app/profile/page.tsx`); fix `GuestGate` & card toasts routing to `/auth/signup` instead of `/onboarding` -> `/auth/signin`; fix `CookieBanner` first-visit `Cancel` & `z-[70]`; add skip link in `app/layout.tsx` and fix nested `<main>` in `app/offline/page.tsx`; add clipboard fallback + `aria-label`s to Share/Back in `ProjectDetailClient.tsx`. | `AUD-01`, `AUD-02`, `AUD-04`, `AUD-13`, `AUD-15`, `AUD-21` |
| **PR 2 — Design Tokens & Mobile Navigation** | Merge Light + Dark variables from `tokens.css` into `app/globals.css`, replace hardcoded `bg-white` / `#AE2E00`, upgrade `BottomNav` to 5 tabs including `Loans`, and add `44px` mobile hit areas. | `AUD-03`, `AUD-17`, `AUD-18` |
| **PR 3 — Progressive 3-Step Brief & Open Explore** | Introduce `/brief` (local-first guest intent, redirecting `/onboarding` -> `/brief`); update `lib/guest-config.ts` to unlock Explore filters, sort, and browsing; add soft sync prompt + merge-on-signup logic. | `AUD-05`, `AUD-06`, `AUD-20` |
| **PR 4 — Unified Shortlist & 4-Project Compare** | Ship `/shortlist` (merging `SAVED_IDS` & `CURATED_IDS`, redirecting `/dashboard` & `/saved`); add Undo toast + error Retry; align Compare limit to 4 across `CompareBar`, `/compare`, and `?ids=`. | `AUD-09`, `AUD-12`, `AUD-14`, `AUD-19` |
| **PR 5 — 5-Tab Project Dossier & 1-Step Advisor Sheet** | Refactor `ProjectDetailClient.tsx` from 9 tabs + 2 sections to 5 tabs (preserving legacy `#finance`/`#rera`/`#builder` hash routing); replace dual mobile top bars & overlapping `Contact`/`CompareBar`; unify `LeadQualificationSheet` + `CallbackRequestSheet` into 1-step `AdvisorSheet` with inline validation & `Drawer.Title`. | `AUD-07`, `AUD-08`, `AUD-10`, `AUD-11` |
| **PR 6 — Unified Account & AI Advisor Preview** | Consolidate `/profile/*` into `/account` tabs with confirmed cloud-synced Reset; add guest sample Q&A preview on `/advisor` (redirecting `/ai-chat`). | `AUD-16`, `AUD-20` |

### 3.3 URL Redirect & Compatibility Checklist (Zero Broken Links)
Configure Next.js redirects (`next.config.ts` or `proxy.ts`) so existing bookmarks, emails, and SEO links never 404:
- `/dashboard` -> `/shortlist` (308 / permanent once shipped)
- `/saved` -> `/shortlist?tab=picks`
- `/onboarding` -> `/brief`
- `/ai-chat` -> `/advisor`
- `/profile` -> `/account`
- `/profile/personal-info` -> `/account?tab=personal`
- `/profile/preferences` -> `/account?tab=brief`
- `/profile/privacy` -> `/account?tab=privacy`
- `/projects/[slug]#finance` / `#bank-approvals` -> auto-activates `Pricing & Loan` tab
- `/projects/[slug]#rera` / `#legal` / `#builder` -> auto-activates `RERA & Builder` tab
- `/projects/[slug]#pros-cons` / `#why-fits` -> auto-activates `Overview & Fit` tab

---

### Checkpoint — Phase 8 Complete
- **Decided:** Prepared the complete 15-participant usability test script & recording sheet (marked uncollected), live WCAG 2.2 AA verification checklist, 14-day PostHog baseline metrics framework, phased 6-PR engineering rollout plan, and URL redirect compatibility checklist.
