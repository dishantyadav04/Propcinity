# Propcinity UX Redesign — Phases 3, 4 & 5: Users, Information Architecture, Flows & Wireframes

---

## Phase 3: Users, Journeys & Success Metrics

### 3.1 Lightweight Personas (Jobs-to-be-Done)

> **Evidence label:** All three personas below are **Assumed** from Propcinity's product scope, Pune locality data, Match % criteria, and finance engine (`lib/finance-engine.ts`, `lib/match-score.ts`). No live interview transcripts or analytics cohorts were available; validate these during Phase 8 usability testing.

| Persona (Assumed) | Context & Device | Core Job-to-be-Done (JTBD) | Top Anxieties | Success Signal |
|---|---|---|---|---|
| **1. First-Time Family Buyer** *(e.g. dual-income couple in Baner / Wakad / Kharadi, 2–3 BHK, ₹85L–₹1.5Cr)* | **Mobile-first** (commute/evening browsing), switches to desktop on weekends with spouse | *"When I'm shortlisting a home for my family, help me narrow 100+ Pune projects down to 3–5 trustworthy, RERA-safe options I can actually afford—without getting spammed by 20 brokers."* | Hidden costs (GST, stamp duty, floor rise), possession delays, phone number leaked to cold-callers, overwhelming real-estate jargon | Finds 3+ high-fit projects, checks total all-in cost + EMI, shares shortlist with spouse, books 1 trusted advisor call |
| **2. Finance-Led Upgrader** *(e.g. salaried professional upgrading from rented/older 2 BHK to 3–4 BHK, ₹1.2Cr–₹2.5Cr)* | **Responsive (Mobile + Desktop)**; heavily uses calculators and comparison tables | *"Before I visit sites, show me my true loan ceiling, 7-year bank cost, and under-construction rent+Pre-EMI carry so I don't overstretch my monthly cash flow."* | Credit-score pull anxiety, comparing headline interest rate vs. true total cost, switching between loan tools and project pricing | Completes local finance profile once, sees consistent funding verdict across Loans Hub, Project Dossier, and Compare |
| **3. Analytical Investor / Remote Evaluator** *(e.g. investor or out-of-city buyer comparing micro-markets like Hinjawadi vs. Wagholi)* | **Desktop-primary**, relies on structured comparisons, RERA filings, and builder delivery history | *"Help me compare price/sq ft, builder track record, litigation flags, and possession timelines side-by-side so I can spot risk before putting down a token."* | Glossy brochures hiding litigation or expired RERA dates, inconsistent specs across listings, inability to filter/sort quickly | Filters by price/sq ft & possession, inspects RERA dossier & cons, compares 3–4 projects with "Diff only" on, asks AI targeted risk questions |

---

### 3.2 Current Buyer Journey & Friction Map

| Stage | Current Path (Observed) | User Goal | Key Friction Points (Audit Refs) | Emotional State (Assumed) |
|---|---|---|---|---|
| **1. Land & Understand** | `/` -> clicks "Find My Property" | Test if Propcinity finds better homes than listing portals | Primary CTA forces `/auth/signup` immediately (`AUD-05`). Mobile has no nav menu on `/` (`AUD-03`). Cookie modal `Cancel` does nothing on first visit (`AUD-04`). | Cautious -> Frustrated by early wall |
| **2. Define Criteria** | `/auth/signup` (4 fields incl. phone) -> `/auth/verify-email` -> `/onboarding` (8 steps) | Share budget, area, BHK and see scored matches fast | Must hand over email, password, AND 10-digit phone + verify email before seeing a single Match % (`AUD-05`, `AUD-20`). Then 8 steps including inconsistent auto-advance and a 35-button rating matrix (`AUD-06`). | Fatigued, drop-off risk |
| **3. Explore & Filter** | `/explore` | Narrow projects by city, BHK, budget, possession | Guests locked out of ALL filters, ALL sorts, and cards after #6 (`AUD-05`). Clicking "Get started free" on locks lands on `/auth/signin` instead of Sign Up (`AUD-02`). Small 24–32px chips on mobile (`AUD-17`). | Blocked / confused |
| **4. Inspect a Project** | `/projects/[slug]` | Judge fit, true cost, floor plans, location, RERA & builder safety | 9 horizontal tabs PLUS 2 separate below-the-fold sections (Finance split from Pricing; RERA split from Legal) (`AUD-07`). 174px top chrome + overlapping `CompareBar` & `Contact` pill on mobile (`AUD-08`). Share button silently fails on desktop (`AUD-13`). | Overwhelmed, hunting for info |
| **5. Shortlist & Compare** | `ProjectCard` (`+`) -> `/dashboard` -> `CompareBar` -> `/compare` | Keep top 3–5 picks and compare trade-offs | Confusing split between "Dashboard", "Shortlist", and "Saved" (`AUD-09`). Removal has no Undo button in toast (`AUD-12`). Compare advertises 5 but shared links cut to 4 (`AUD-14`). | Uncertain where picks live |
| **6. Check Loan & Enquire** | `/loans` -> `LeadQualificationSheet` / `CallbackRequestSheet` | Confirm affordability and speak to 1 advisor | `/loans` unreachable from mobile `BottomNav` (`AUD-03`). Consultation sheet forces 2 steps (4 dropdowns re-asking known info), full-width desktop drawer, toast-only validation (`AUD-10`). Mobile CTA flips Ask AI above Advisor (`AUD-11`). | Hesitant to submit form |
| **7. Return & Refine** | `/profile` -> edit preferences | Adjust budget or areas as search evolves | All 4 edit links in `/profile` open the wrong onboarding step (off by +1) (`AUD-01`). Personal info & preferences pages are orphaned; Reset has no confirmation (`AUD-16`). | Broken trust |

---

### 3.3 Success Metrics (Baseline to Be Measured Before Release)

> **Note:** No historical PostHog metrics were present in the codebase. Capture a 14-day pre-redesign baseline in PostHog before shipping changes.

1. **Time to First Scored Match (TTFM):** Median seconds from landing on `/` to seeing personalized Match % scores on Explore/Shortlist *(Target: under 90 seconds, zero forced sign-up beforehand)*.
2. **Buyer Brief Completion Rate:** `%` of users starting the Buyer Brief who reach scored results *(3-step progressive brief vs. 8-step post-auth wizard)*.
3. **Explore Filter & Detail Engagement:** `%` of Explore sessions using at least 1 filter/sort and opening >= 1 Project Dossier.
4. **Shortlist-to-Compare Progression:** `%` of sessions with >= 2 shortlisted projects that open `/compare`.
5. **Mobile Loans Discovery Rate:** `%` of mobile sessions visiting `/loans` (currently missing from `BottomNav`).
6. **Qualified Consultation Conversion & Form Error Rate:** `%` of `LeadQualificationSheet` opens that complete submission + reduction in validation/abandonment errors.
7. **Preference Edit Success Rate:** `%` of `/profile` preference edits saved without abandoning or hitting the wrong step (fixes `AUD-01`).

---

## Phase 4: Information Architecture

### 4.1 Core Structural Decisions
1. **Unify "Dashboard / Saved / Shortlist" into one place: `Shortlist` (`/shortlist`)** (`AUD-09`). Every project bookmark (`Save to Shortlist`) adds to `Your Picks`, while preference-ranked recommendations live right beside it in `Matched for You`—no more competing `SAVED_IDS` vs. `CURATED_IDS` mental models.
2. **Promote `Loans` into primary mobile navigation** (`AUD-03`). Real estate decisions in India are inseparable from home-loan math; hiding `/loans` on mobile breaks the core value proposition.
3. **Make the Buyer Brief guest-accessible and progressive (`/brief`)** (`AUD-05`, `AUD-06`). Anyone can complete the 3-step Buyer Brief in under 60 seconds and immediately see live Match % scores across Explore and Shortlist (saved in `localStorage`). Account creation is offered right where cross-device sync, AI Advisor, or saving notes adds real value.
4. **Consolidate Project Dossier from 9 tabs + 2 stacked sections into 5 clear decision tabs** (`AUD-07`):
   - **Overview & Fit** (Specs + Match % breakdown + Honest Pros & Cons)
   - **Pricing & Loan** (Unit configs + All-in cost breakdown + Personal Finance & Bank offers)
   - **Plans & Amenities** (Master plan + Floor plans + Internal/External amenities)
   - **Location** (Interactive Map + Nearby essentials)
   - **RERA & Builder** (MahaRERA statutory dossier + Legal/Litigation status + Builder track record)

### 4.2 New Buyer Sitemap

```text
Propcinity (Responsive Web + PWA)
├── /                         Home (Value prop, live interactive Brief entry, sample dossier, trust model)
├── /brief                    3-Step Buyer Brief (Works for guests & signed-in users; replaces /onboarding)
├── /explore                  Explore Projects (Full filters, sort, grid/list, live Match %, Compare bar)
│   └── /projects/[slug]      Project Dossier (5 unified tabs + Sticky Advisor CTA + Compare toggle)
├── /shortlist                Shortlist (Tab 1: Your Picks | Tab 2: Matched for You | Brief Summary Bar)
├── /compare                  Side-by-Side Compare (Up to 4 projects everywhere, Diff-only, Finance fit, Share)
├── /loans                    Loans Hub (Quick EMI + Affordability + Bank Offers + Subnav)
│   ├── /loans/affordability  Affordability Calculator
│   ├── /loans/emi-calculator EMI Calculator
│   ├── /loans/compare        Bank Offer Comparison
│   └── /loans/guides         Home Loan Guides
├── /advisor                  AI Advisor (Sample Q&As visible to guests + 5/day chat for members + Callback)
├── /account                  Account & Settings (Tabs: Buyer Brief | Personal Info | Privacy & Theme)
├── /auth/*                   Sign Up / Sign In / Verify Email / Reset Password (Unified Auth Card)
├── /blogs & /blogs/[slug]    Editorial Guides
├── /locations/[city]/[loc]   SEO Locality Pages
├── /about, /faq, /contact    Company & Support
├── /privacy-policy, /terms-and-conditions, /cookies   Legal & Consent
└── /admin/*                  Internal Operations (Unchanged, out of buyer redesign scope)
```

### 4.3 Unified Navigation Model

- **Desktop Top Bar (`>= 768px`, height `64px`):**
  - Left: `BrandLogo` (links to `/shortlist` if user has a brief/account, else `/`)
  - Center (5 primary links): `Explore` · `Shortlist` *(with count badge)* · `Compare` *(with count badge)* · `Loans` · `AI Advisor`
  - Right: Expandable Search · Theme Toggle (Light/Dark) · `Account` avatar *(or `Sign In` / `Start Brief` for guests)*
- **Mobile Top Bar (`< 768px`, height `56px`):**
  - On top-level pages (including `/`): `BrandLogo` · Search trigger · `Account` / `Sign In` button (and `Menu` only for secondary links: Guides, FAQ, About, Contact, Theme).
  - On `/projects/[slug]`: **Single Contextual Top Bar** replaces the global TopHeader on scroll (`Back` 44px · Truncated Project Name · `Share` 44px · `Save` 44px), reclaiming 64px of vertical viewport (`AUD-08`).
- **Mobile Bottom Navigation (`< 768px`, height `64px + safe-area`, 5 tabs):**
  1. `Explore`
  2. `Shortlist` *(shows count dot)*
  3. `Compare` *(shows count badge)*
  4. `Loans` *(fixes `AUD-03`)*
  5. `Advisor` *(AI + Human callback entry)*
  - Hidden only on `/auth/*`, `/brief`, `/admin/*`, and legal docs. Visible on `/` after hero or replaced cleanly on `/projects/[slug]` by a **Unified Sticky Action Bar** (`Talk to Advisor` primary + `Ask AI` secondary + `Compare` toggle) so bottom overlays NEVER collide (`AUD-08`).

### 4.4 Old-to-New Feature & Route Mapping (Zero Silent Drops)

| Old Route / Feature | New Route / Location | Change Summary & Rationale |
|---|---|---|
| `/` (Landing) | `/` (Landing) | Keeps editorial dossier & trust proof; primary CTA now launches 3-step `/brief` directly (no auth wall) (`AUD-05`). |
| `/onboarding` (8-step post-auth wizard) | `/brief` (3-step progressive brief; `/onboarding` redirects to `/brief`) | Cuts 8 steps to 3, works before sign-up; 7-factor weight tuning moves to optional "Customize weights" drawer on `/shortlist` & `/account` (`AUD-06`). |
| `/dashboard` (`Your shortlist`) | `/shortlist` (`/dashboard` redirects cleanly) | Unified naming; splits "Your Picks" and "Matched for You"; adds Undo toast & error Retry (`AUD-09`, `AUD-12`). |
| `/saved` (legacy redirect stub) | `/shortlist?tab=picks` (`/saved` redirects cleanly) | Eliminates `SAVED_IDS` vs `CURATED_IDS` duplication (`AUD-09`). |
| `/explore` (locked filters/sort/6 cards for guests) | `/explore` | Unlocks core filters, sort, and browsing for all visitors; adds live city/brief strip and 44px mobile touch targets (`AUD-05`, `AUD-17`). |
| `/projects/[slug]` (9 tabs + `#section-finance` + `#section-rera`) | `/projects/[slug]` (5 unified tabs; old hashes `#finance`, `#rera`, `#pros-cons`, `#legal`, `#builder` auto-select their new parent tab) | Eliminates tab overload and split Pricing/Finance & Legal/RERA journeys (`AUD-07`). |
| `ProjectCard` `+` button & `ProjectDetail` Heart/Plus | Single `Bookmark` ("Shortlist") toggle everywhere | One mental model, synced locally for guests and to Supabase for signed-in users (`AUD-09`). |
| `CompareBar` (5 items) & `/compare` (4 via URL) | `CompareBar` & `/compare` (Consistent **max 4** projects) | Fixes limit mismatch (`AUD-14`), adds Undo to Clear All, prevents mobile overlap with Detail CTA (`AUD-08`). |
| `/loans`, `/loans/affordability`, `/loans/emi-calculator`, `/loans/compare`, `/loans/guides` | Same routes, now linked in Mobile `BottomNav` | Preserves all 5 loan routes & local-first privacy engine; makes Loans 1-tap reachable on mobile (`AUD-03`). |
| `/ai-chat` (hard guest lock) | `/advisor` (`/ai-chat` redirects cleanly) | Shows interactive sample Pune Q&As to guests before sign-up; keeps 5/day limit + Callback escalation (`AUD-20`). |
| `LeadQualificationSheet` & `CallbackRequestSheet` (2-step full-width drawer) | Unified `AdvisorSheet` (1-step when brief exists, max-w-lg desktop modal / mobile sheet) | Cuts repetitive questions, adds inline validation + `Drawer.Title`, preserves unchecked opt-in `financeSnapshot` consent (`AUD-10`). |
| `/profile`, `/profile/personal-info`, `/profile/preferences`, `/profile/privacy` | `/account` with 3 inline tabs (Brief & Weights, Personal Info, Privacy & Theme); old `/profile/*` routes redirect to corresponding tab | Fixes all 4 broken `?step=` edit links (`AUD-01`), ends orphaned subpages, adds confirmation modal on Reset (`AUD-16`). |
| `CookieBanner` | `CookieBanner` (`z-[70]`, fixed `Cancel` behavior) | Eliminates first-visit modal trap and BottomNav z-index clash (`AUD-04`). |
| `/offline`, `/blogs/*`, `/locations/*`, `/about`, `/faq`, `/contact`, legal pages | Preserved; `/offline` fixes nested `<main>` (`AUD-15`) | All SEO, editorial, legal, and PWA capabilities retained. |
| `/admin/*` (17 internal routes) | Preserved unchanged | Out of buyer redesign scope; compatible with unified data contracts. |

---

## Phase 5: Redesigned Flows & Low-Fidelity Wireframes

### 5.1 Key Flow Improvements (Cutting Steps & Decisions)

#### Flow 1: First Visit -> Personalized Match % Shortlist
- **Before (11+ steps, hard auth wall):** `/` -> `/auth/signup` (4 fields) -> `/auth/verify-email` (leave site, open email) -> `/onboarding` Step 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7 (consent) -> 8 (35 rating buttons) -> 1s delay -> `/dashboard`.
- **After (3 steps, value first):**
  1. `/` -> Tap **"Build My Shortlist (60s)"** (or browse `/explore` directly).
  2. **Step 1 of 3 — Location & Goal:** Pick City (single tap) + Preferred Localities (multi-select chips) + Goal (`Family Home` / `Investment` / `Both`).
  3. **Step 2 of 3 — Home & Budget:** Pick Property Type + BHK + Budget Range (presets or Min/Max ₹ Lakhs with live `min <= max` validation).
  4. **Step 3 of 3 — Timeline & Extras:** Pick Possession Window + Optional Must-Haves -> Live CTA **"View 14 Scored Matches"** -> lands directly on `/explore` (sorted by Match %) with a subtle banner to save/sync free anytime.
- **Decisions cut:** Removed mandatory pre-value signup, phone capture, email verification, consent interruption, and 35-button weighting matrix from first run (reduced from 11+ steps to **3**).

#### Flow 2: Project Evaluation & Side-by-Side Comparison
- **Before:** Scroll through 9 tabs + 2 separate stacked sections below -> hunt for Pricing vs Finance and Legal vs RERA -> hit overlapping Contact/Compare bars on mobile.
- **After:**
  1. Open `/projects/[slug]` -> See Hero Photo, Price Range, Match % badge, and RERA Verified pill immediately above the fold.
  2. Switch cleanly across **5 decision tabs** (`Overview & Fit`, `Pricing & Loan`, `Plans & Amenities`, `Location`, `RERA & Builder`).
  3. Tap **Compare** (adds to floating bar, max 4) or **Shortlist** (saved with Undo toast).
  4. Tap **Compare Now** -> `/compare` with sticky project headers, `Show differences only` toggle, and inline Finance Fit verdict.

#### Flow 3: Loan Check -> 1-Step Advisor Consultation
- **Before:** Mobile user can't find `/loans` -> opens Consultation Sheet -> Step 1 (Name/Phone/Time) -> Step 2 (4 dropdowns re-asking Purpose/Timeline) -> toast-only validation.
- **After:**
  1. Tap **Loans** in BottomNav (mobile) or TopHeader (desktop) -> Toggle `EMI` / `Affordability` -> Profile saves locally (`localStorage`) with zero CIBIL pull.
  2. Tap **Talk to Advisor** (from Loans, Project Dossier, or Compare) -> Opens **1-Step Advisor Sheet**:
     - Prefilled Name, Phone (+91), Preferred Call Slot (3 tap pills, not a dropdown).
     - Compact summary pill of known context (`3 BHK · ₹1Cr–₹1.5Cr · Within 1 yr · Change` expands optional qualification selects only if needed).
     - Unchecked-by-default explicit consent checkbox to attach rounded Finance Summary (`financeConsent`).
     - Explicit inline validation under each field + zero-brokerage reassurance -> **Request Advisor Call** -> Instant confirmation state with advisor callback window.

---

### 5.2 Low-Fidelity Wireframes (Mobile 360px & Desktop 1440px)

#### Wireframe A: 3-Step Progressive Buyer Brief (`/brief`)
```text
MOBILE (360px)                           DESKTOP (1440px)
+----------------------------------+     +------------------------------------------------------+
| [Logo]  Step 2 of 3       [Exit] |     | [Logo]         Step 2 of 3  [=======----]     [Exit] |
| [==============--------]  67%    |     +------------------------------------------------------+
+----------------------------------+     |                                                      |
|                                  |     |          +----------------------------------+        |
|  What home & budget fit you?     |     |          | What home & budget fit you?      |        |
|  Used to compute your Match %.   |     |          | Used to compute your Match %.    |        |
|                                  |     |          |                                  |        |
|  Property type                   |     |          | Property type                    |        |
|  [Apartment*] [Villa] [Plot]     |     |          | [Apartment*] [Villa] [Plot] [PH] |        |
|                                  |     |          |                                  |        |
|  Bedrooms (select all)           |     |          | Bedrooms                         |        |
|  [1 BHK] [2 BHK*] [3 BHK*]       |     |          | [1BHK] [2BHK*] [3BHK*] [4BHK+]   |        |
|  [4 BHK] [4 BHK+] [Studio]       |     |          |                                  |        |
|                                  |     |          | Total budget                     |        |
|  Total budget                    |     |          | [Under 50L] [50L-1Cr]            |        |
|  [Under 50L]  [50L-1Cr]          |     |          | [1Cr-2Cr*]  [2Cr-5Cr]            |        |
|  [1Cr-2Cr*]   [2Cr-5Cr]          |     |          | Min [ 100 ] L   Max [ 160 ] L    |        |
|  Min [ 100 ] L   Max [ 160 ] L   |     |          |                                  |        |
|                                  |     |          | Live preview: 12 Pune projects   |        |
|  Live preview: 12 Pune matches   |     |          | [ Back ]   [ Continue -> ]       |        |
+----------------------------------+     |          +----------------------------------+        |
| [ Back ]  [   Continue ->     ]  |     +------------------------------------------------------+
+----------------------------------+
```

#### Wireframe B: Explore Projects (`/explore`)
```text
MOBILE (360px)                           DESKTOP (1440px)
+----------------------------------+     +------------------------------------------------------+
| [Logo]   [Search]      [Sign In] |     | [Logo]  Explore* Shortlist(3) Compare(2) Loans AI [P]|
+----------------------------------+     +------------------------------------------------------+
| Explore Pune Projects            |     | Explore Pune Projects        [Edit Brief: 3BHK <=1.5C]|
| [ Search project, area...    ]   |     | [Search...] [City v] [BHK v] [Budget v] [More] [Sort]|
| [Filters (2)] [Sort: Match v]    |     | Active: [Baner x] [3 BHK x] [Clear all]   14 results |
| [Baner x] [3 BHK x]   14 results |     +------------------------------------------------------+
+----------------------------------+     | +----------------+ +----------------+ +------------+ |
| +------------------------------+ |     | | [Photo]   [BM] | | [Photo]   [BM] | | [Photo][BM]| |
| | [Photo] [RERA]       [Save]  | |     | | RERA · 92% Fit | | RERA · 88% Fit | | RERA · 84% | |
| | Project Name · Baner         | |     | | Project A      | | Project B      | | Project C  | |
| | 92% Match · By Builder A     | |     | | ₹1.22 Cr+      | | ₹1.08 Cr+      | | ₹1.38 Cr+  | |
| | ₹1.22 Cr+    2, 3 BHK        | |     | | 3 BHK · Dec 27 | | 2-3BHK · Ready | | 3 BHK · 28 | |
| | Dec 2027 · 1,140 sq ft       | |     | | [Cmp][Details] | | [Cmp][Details] | | [Cmp][Det] | |
| | [ Compare ]   [ View Dossier]| |     | +----------------+ +----------------+ +------------+ |
| +------------------------------+ |     +------------------------------------------------------+
| [ 2 in Compare · Compare Now > ] |     |     [ Compare (2/4): Proj A x | Proj B x | Compare ] |
+----------------------------------+     +------------------------------------------------------+
| Exp* | Short | Cmp(2)| Loan | AI |
+----------------------------------+
```

#### Wireframe C: Project Dossier — 5 Unified Tabs (`/projects/[slug]`)
```text
MOBILE (360px — Single Top Bar)          DESKTOP (1440px)
+----------------------------------+     +------------------------------------------------------+
| [<] Project Name    [Share][BM]  |     | [Logo]  Explore  Shortlist  Compare  Loans  AI  [P]  |
+----------------------------------+     +------------------------------------------------------+
| [       Hero Photo 1/8        ]  |     | Home > Pune > Baner > Project Name                   |
| Project Name · By Builder        |     | +-----------------------------+ +------------------+ |
| Baner, Pune · RERA Verified      |     | |     Gallery Slider          | | Starting ₹1.22Cr | |
| ₹1.22 Cr – ₹1.68 Cr All-incl.    |     | +-----------------------------+ | Zero Brokerage   | |
| [ 92% Strong Match · Breakdown ] |     | [Overview&Fit*][Pricing&Loan] | [Talk to Advisor]| |
+----------------------------------+     | [Plans&Amen][Location][RERA]  | [Ask AI]         | |
| [Overview*][Pricing&Loan][Plans] |     +-------------------------------+ [Shortlist][Cmp] | |
+----------------------------------+     | Key Specs Grid (6 cards)      | [Share Link]     | |
| Key Specs (Carpet, Towers, Poss) |     | Why This Fits You (92% bars)  | Quick Facts      | |
| Why This Fits You (5 bars)       |     | Honest Pros & Cons (2-col)    | · Config: 2-3BHK | |
| Honest Pros & Cons               |     |                               | · RERA: Verified | |
|                                  |     | (Tab 2: Unit Prices + EMI +   | · Litigation: No | |
|                                  |     |  Personal Funding Plan +      +------------------+ |
|                                  |     |  Top Bank Offers in ONE tab)                       |
+----------------------------------+     | (Tab 5: MahaRERA QR + Filing                       |
| [Talk to Advisor] [AI] [Cmp]     |     |  History + Legal + Builder)                        |
+----------------------------------+     +------------------------------------------------------+
```

#### Wireframe D: 1-Step Advisor Consultation Sheet (`AdvisorSheet`)
```text
MOBILE (360px — Bottom Sheet)            DESKTOP (1440px — Centered Modal max-w-lg)
+----------------------------------+     +---------------------------------------------+
|             [ --- ]              |     | Talk to a Pune Advisor                  [X] |
| Talk to a Pune Advisor       [X] |     | For Lodha Panache · Zero buyer brokerage    |
| For Project Name · ₹0 brokerage  |     +---------------------------------------------+
+----------------------------------+     | Context from your brief:                    |
| Context: 3 BHK · 1-1.5Cr [Edit]  |     | 3 BHK · ₹1–1.5 Cr · Within 1 yr   [Change]  |
|                                  |     |                                             |
| Full name *                      |     | Full name *             Mobile (+91) *      |
| [ Ananya Kulkarni              ] |     | [ Ananya Kulkarni   ]   [+91 | 9876543210 ] |
|                                  |     |                                             |
| Mobile number *                  |     | Preferred call slot                         |
| [+91 | 98765 43210             ] |     | [Morning 9-12*] [Afternoon 12-4] [Eve 4-7]  |
|                                  |     |                                             |
| Preferred call time              |     | [ ] Share rounded finance summary (loan &   |
| [Morning*] [Afternoon] [Evening] |     |     EMI band only; never exact income)      |
|                                  |     |                                             |
| [ ] Share rounded finance summary|     | Privacy: Builder only gets details if you   |
|     (never exact income)         |     | explicitly enquire.                         |
|                                  |     |                                             |
| [     Request Advisor Call     ] |     | [         Request Advisor Call            ] |
+----------------------------------+     +---------------------------------------------+
```

---

### Checkpoint — Phases 3, 4 & 5 Complete
- **Decided:** Defined 3 JTBD personas (Assumed), mapped current friction points to code-verified audit IDs, set 7 baseline metrics, designed a unified 5-destination IA (`Explore`, `Shortlist`, `Compare`, `Loans`, `AI Advisor`), mapped every legacy route/feature so nothing drops silently, compressed onboarding from 8 post-auth steps to a 3-step guest-capable Buyer Brief, consolidated Project Dossier from 9 tabs + 2 stacked sections into 5 tabs, and drew mobile + desktop low-fi wireframes.
- **Next:** Phase 6 (Design System — light & dark tokens in `tokens.css` and `tokens.json`, typography/spacing/motion scales, and 10 full-state component specifications).
