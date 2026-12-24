# Propcinity UX Redesign — Phase 7a: High-Fidelity Screen Specifications (Appendix C)

All 12 core buyer screens are organized into 3 batches of 4 screens so nothing is skipped. Every screen specifies its single primary action, priority order, mobile (`360px`) & desktop (`1440px`) layout, all 8 required states, exact verb+object microcopy, interactions, accessibility rules, and the specific user problems solved.

## Screen Tracker Table

| # | Screen | Route | Batch | Status |
|---|---|---|---|---|
| 1 | Home / Landing | `/` | Batch 1 | Specified & Prototyped |
| 2 | Progressive Buyer Brief (3-Step) | `/brief` *(replaces `/onboarding`)* | Batch 1 | Specified & Prototyped |
| 3 | Explore Projects | `/explore` | Batch 1 | Specified & Prototyped |
| 4 | Project Dossier (5 Unified Tabs) | `/projects/[slug]` | Batch 1 | Specified & Prototyped |
| 5 | Shortlist *(replaces Dashboard & Saved)* | `/shortlist` | Batch 2 | Specified & Prototyped |
| 6 | Side-by-Side Compare | `/compare` | Batch 2 | Specified & Prototyped |
| 7 | Home Loans Hub & Calculators | `/loans/*` | Batch 2 | Specified & Prototyped |
| 8 | AI Advisor | `/advisor` *(replaces `/ai-chat`)* | Batch 2 | Specified & Prototyped |
| 9 | 1-Step Advisor Consultation Sheet | Overlay (`AdvisorSheet`) | Batch 3 | Specified & Prototyped |
| 10 | Sign Up / Sign In | `/auth/*` | Batch 3 | Specified & Prototyped |
| 11 | Account, Brief & Privacy | `/account` *(replaces `/profile/*`)* | Batch 3 | Specified & Prototyped |
| 12 | Offline, Error & Cookie Consent | `/offline`, Error Boundary, `CookieBanner` | Batch 3 | Specified & Prototyped |

---

## Batch 1: Discovery & Evaluation Core

### Screen 1: Home / Landing (`/`)
- **Goal & Primary Action:** Communicate Propcinity's decision-intelligence value (Match %, MahaRERA verification, zero buyer brokerage) and launch the buyer straight into the 3-step brief with **zero upfront sign-up**. Primary CTA: **`Build my shortlist`** -> `/brief`. Secondary: **`Browse all projects`** -> `/explore`.
- **Content Priority Order:** (1) Clear value headline + subcopy, (2) Primary & secondary CTAs, (3) Verified platform stats strip, (4) Interactive Sample Dossier card (explicitly tagged `Sample data`), (5) 3-step How It Works + Zero-Brokerage strip, (6) Match % Criteria Index + Disclaimer, (7) Propcinity vs. Listing Portals ledger, (8) Closing CTA (`Build my shortlist` / `Check loan eligibility`).
- **Layout:**
  - *Mobile (`360px`):* Top bar (`56px`) with Logo, Search, and `Sign in` + Menu drawer (fixing `AUD-03`); single-column stacked hero (`Build my shortlist` full-width `48px` height); sample dossier below; horizontal-scroll comparison table with scroll cue; persistent 5-tab `BottomNav` (or shown once scrolling past hero).
  - *Desktop (`1440px`):* `1200px` centered container; 12-col split hero (7-col thesis + 5-col Sample Dossier); 3-column process ledger; 2-column Match % index.
- **States:**
  - *Default:* Live platform counts hydrated; sample dossier interactive.
  - *Loading:* Stats strip shows inline pulse bars (`--color-surface-raised`); hero copy and CTAs render immediately via SSR.
  - *Empty:* If stats API returns 0, hides numeric count strip cleanly rather than displaying `0 projects`.
  - *Error:* Stats fetch failure falls back gracefully to qualitative trust strip ("Pune RERA-verified projects · Zero buyer brokerage").
  - *Success:* Returning user with an existing local/cloud brief sees hero CTA adapt to **`View my shortlist`** + secondary **`Edit my brief`**.
  - *Offline:* Cached PWA shell renders with subtle top offline banner; `"Browse cached shortlist"` available if previously visited.
  - *No permission:* Public route (all visitors allowed).
  - *Very long content:* Sample project title truncates cleanly with `truncate`; comparison table cells wrap cleanly without breaking row alignment.
- **Microcopy:**
  - H1: *"Choose the right home with verified facts, not listing noise."*
  - Primary CTA: **`Build my shortlist`** (sub-caption: *"Takes 60 seconds · No sign-up required"*)
  - Legal/trust note preserved verbatim: *"Match % reflects preference fit. It is not legal certification or an investment return forecast."* and *"Builders pay us. Buyers pay ₹0."*
- **Interactions & Transitions:** Smooth `150ms` button hover/press; clicking any Match % factor on the sample dossier highlights its explanation; Skip-to-content link visible on first `Tab`.
- **Accessibility:** Strict `h1` -> `h2` -> `h3` order; Skip link -> Header -> Hero CTA -> Sample Dossier -> Sections; `aria-label="Illustrative Propcinity project dossier"`.
- **Why It Is Better:** Removes the pre-value `/auth/signup` wall (`AUD-05`) and gives mobile visitors full navigation access (`AUD-03`), dramatically lowering time-to-first-value.

---

### Screen 2: Progressive Buyer Brief (`/brief`)
- **Goal & Primary Action:** Capture the buyer's core criteria in **3 fast steps** (working for guests locally and syncing for signed-in users) and immediately deliver scored matches. Primary CTA: **`Continue`** (Steps 1–2) -> **`View [N] scored matches`** (Step 3).
- **Content Priority Order:** (1) Sticky compact progress bar (`Step X of 3` + `%` + `Exit to Explore`), (2) Step question + 1-line "Why we ask", (3) Focused inputs (`Step 1`: City, Localities, Goal; `Step 2`: Property Type, BHK/Plot Size, Budget presets + Min/Max Lakhs; `Step 3`: Possession Timeline + Optional Must-Haves), (4) Live matching project count preview, (5) Sticky Back / Continue footer.
- **Layout:**
  - *Mobile (`360px`):* Full-bleed calm canvas with sticky header (`56px`) and sticky bottom action bar (`Back` + `Continue` `48px` height) safe above keyboard (`interactiveWidget: resizes-content`).
  - *Desktop (`1440px`):* Centered `max-w-xl` framed editorial card on architectural grid canvas.
- **States:**
  - *Default:* Step 1 shows available cities; no accidental hidden default.
  - *Loading:* City/locality chips show 4 shimmer pills (`min-h-11`).
  - *Empty:* If a city has no listed localities, shows manual locality input immediately ("Type an area in Pune and press Enter").
  - *Error:* Inline validation under fields (`Budget minimum cannot exceed maximum`; `Select at least one city`); if cities API fails, shows inline error + **`Retry loading cities`** button.
  - *Success:* Submitting Step 3 writes immediately to `localStorage` (and Supabase if signed in), shows instant confirmation toast (**`"Brief saved — 14 matches ranked"`**), and routes straight to `/explore` (no artificial 1s sleep).
  - *Offline:* Works offline against cached city/project list; queues cloud sync once back online.
  - *No permission:* Publicly accessible for guests and signed-in users alike (consent for builder sharing is collected only when creating an account or booking an advisor call, preserving legal rules without blocking discovery).
  - *Very long content:* Localities collapse behind `+N more` toggle; custom locality chips wrap cleanly with `44px` remove targets.
- **Microcopy:**
  - Headings: `Step 1: Where and why are you buying?` · `Step 2: What home and budget fit you?` · `Step 3: When do you plan to move?`
  - Error: *"Minimum budget (₹1.6 Cr) must be lower than maximum (₹1.2 Cr)."*
- **Interactions & Transitions:** Consistent manual `Continue` across all 3 steps (no jarring auto-advance surprise as in old Step 2 vs Step 6); `200ms` horizontal slide respecting `prefers-reduced-motion`; keyboard `Enter` adds locality chip without prematurely submitting form.
- **Accessibility:** `h1` sr-only or visible page title + `h2` per step; `role="group"` with `aria-labelledby` on chip groups; `aria-pressed` on toggles; `aria-live="polite"` announces live match count changes.
- **Why It Is Better:** Cuts 8 post-auth steps + 35 weight buttons + 1s artificial delay down to 3 calm, consistent, guest-friendly steps (`AUD-05`, `AUD-06`), preserving 7-criterion weight tuning inside an optional "Customize weights" drawer on `/shortlist` and `/account`.

---

### Screen 3: Explore Projects (`/explore`)
- **Goal & Primary Action:** Let every buyer (guest or signed-in) search, filter, sort, and compare Pune projects scored against their brief. Primary CTA per card: **`View dossier`**; secondary: **`Compare`** & **`Shortlist`**.
- **Content Priority Order:** (1) Compact visible page title + Brief status pill (`3 BHK · ₹1–1.5 Cr · Edit brief`), (2) Sticky Search + Filter + Sort + Grid/List bar, (3) Active removable filter chips + live result count, (4) Project Card Grid (or List view), (5) Soft non-blocking sync prompt card after scrolling for guests, (6) Floating `CompareBar` when >= 1 project selected.
- **Layout:**
  - *Mobile (`360px`):* Visible compact heading (`Explore projects`), sticky single-row search + `Filters (N)` button (`44px`) opening a Vaul bottom sheet + `Sort` sheet (`44px`), 1-column cards.
  - *Desktop (`1440px`):* Full inline filter bar (`City`, `BHK`, `Budget`, `Status`, `More filters`), `Sort` menu, `Grid/List` toggle, 3-column card grid.
- **States:**
  - *Default:* All projects browsable and filterable; if brief exists, sorted by Match % descending with Match badge + RERA badge visible.
  - *Loading:* 6 skeleton cards matching exact card geometry (`380px`).
  - *Empty:* Zero-results card with clear reason (`No projects match "3 BHK" under ₹50L in Baner`) + 1-tap **`Reset filters`** and **`Widen budget by 20%`** buttons.
  - *Error:* Dedicated error banner (`Could not load projects`) with **`Retry`** button (never shows "0 projects" on API failure).
  - *Success:* URL query params update smoothly so results are shareable; adding to Shortlist/Compare fires crisp toast with **`Undo`**.
  - *Offline:* Shows cached projects with top info strip (`Viewing saved catalog offline — prices and availability will refresh when connected`).
  - *No permission:* Guests get full search, filters, sort, and browsing (no more 6-card blur wall!); only cloud sync & AI chat prompt free sign-up.
  - *Very long content:* Project titles clamp at 2 lines; builder names truncate cleanly with full title tooltip; active filter chips wrap cleanly.
- **Microcopy:**
  - Search placeholder: *"Search project, locality, or builder..."*
  - Empty state: *"No projects match these filters"* / CTA: **`Clear all filters`**
  - Card actions: **`Compare`** / **`In compare`** · **`View dossier`**
- **Interactions & Transitions:** Debounced `250ms` search; filter sheet shows live count on primary button (**`Show 12 projects`**); card hover deepens border & shadow (`180ms`) without layout shift.
- **Accessibility:** Visible `h1` on both mobile and desktop (`AUD-17`); all filter chips & remove buttons `>= 44px` hit target on mobile; `role="status" aria-live="polite"` announces updated result count; arrow-key navigation in Sort menu.
- **Why It Is Better:** Removes the restrictive guest filter/sort/6-card wall (`AUD-05`), fixes broken guest sign-in redirect (`AUD-02`), deduplicates card BHK facts (`AUD-19`), and meets 44px mobile touch target sizing (`AUD-17`).

---

### Screen 4: Project Dossier (`/projects/[slug]`)
- **Goal & Primary Action:** Give buyers every verified fact needed to decide whether to shortlist, compare, or speak to an advisor about one project — without hunting across 9 tabs + 2 hidden sections. Primary CTA: **`Talk to advisor`** (consistent on both mobile and desktop).
- **Content Priority Order:** (1) Contextual breadcrumb / Mobile top bar, (2) Photo gallery slider with count indicator, (3) Project Identity Header (Name, Builder link, Location link, All-inclusive Price Range, RERA Verified pill, Match % badge), (4) **5 Unified Decision Tabs**: `Overview & Fit` | `Pricing & Loan` | `Plans & Amenities` | `Location` | `RERA & Builder`, (5) Desktop right sticky Advisor + Quick Facts sidebar / Mobile unified bottom action bar.
- **Layout:**
  - *Mobile (`360px`):* Single contextual top bar (`56px`: Back `44px`, Name, Share `44px`, Shortlist `44px`) replacing global TopHeader (`AUD-08`) + sticky 5-tab bar (`48px`) = `104px` total top chrome (down from `174px`!); unified bottom sticky bar (`Talk to advisor` primary + `Ask AI` + `Compare`) replacing `BottomNav` on detail pages so nothing overlaps `CompareBar`.
  - *Desktop (`1440px`):* 12-column grid (8-col gallery + 5-tab panel; 4-col sticky Advisor/Quick-Facts sidebar).
- **States:**
  - *Default:* Opens on `Overview & Fit` (Key Specs, Match % Breakdown, Honest Pros & Cons). Deep-link hashes (`#finance`, `#rera`, `#builder`, `#pros-cons`) automatically switch to the matching unified tab (`Pricing & Loan`, `RERA & Builder`, `Overview & Fit`).
  - *Loading:* Gallery shimmer (`4/3`), header text bars, tab panel skeleton.
  - *Empty:* Missing optional sub-data (e.g., no floor plans uploaded yet) shows clear factual placeholder (`Floor plans will be added once developer files revised drawings`) + **`Ask advisor for floor plans`**.
  - *Error:* Project fetch 404 renders friendly Not Found with **`Explore nearby Pune projects`**; Finance/RERA sub-panel errors stay isolated inside their tab with **`Retry`**.
  - *Success:* Clicking Share uses Web Share API on mobile and falls back cleanly to clipboard copy + toast **`Link copied to clipboard`** (`AUD-13`). Shortlist/Compare toggles update immediately with `Undo`.
  - *Offline:* Cached project overview/specs remain readable; MapLibre tiles & live bank rates show inline offline note.
  - *No permission:* All factual tabs (including Pricing, Pros & Cons, and RERA status) are readable without forced sign-up so buyers can trust Propcinity before sharing email; personalized cross-device AI chat & private notes prompt free sign-up with clear context.
  - *Very long content:* Long RERA filing tables scroll horizontally inside an accessible `tabIndex={0}` wrapper; long builder descriptions collapse after 4 lines with **`Read full track record`**.
- **Microcopy:**
  - Primary CTA: **`Talk to advisor`** (subline: *"Zero buyer brokerage · Direct builder pricing"*)
  - Secondary CTA: **`Ask AI about [Project]`**
  - Tabs: `Overview & Fit` · `Pricing & Loan` · `Plans & Amenities` · `Location` · `RERA & Builder`
- **Interactions & Transitions:** `200ms` cross-fade between tabs (horizontal slide disabled under reduced motion); Prev/Next tab bar at panel footer guides sequential reading (`1 / 5` to `5 / 5`); floor plan lightbox traps focus and supports `Esc` + Left/Right arrows.
- **Accessibility:** `h1` = Project Name; `h2` = Active Tab heading; `role="tablist"` with roving `tabIndex` and Left/Right/Home/End keyboard navigation; Back, Share, and Shortlist buttons all have explicit `aria-label`s and `44px` hit areas (`AUD-13`).
- **Why It Is Better:** Eliminates the confusing 9-tab + 2-hidden-section split (`AUD-07`), reclaims 70px of mobile screen height and eliminates `CompareBar`/`Contact` collision (`AUD-08`), fixes inverted mobile CTA hierarchy (`AUD-11`), and fixes silent desktop Share failure (`AUD-13`).

---

## Batch 2: Shortlist, Comparison, Loans & Advisor

### Screen 5: Shortlist (`/shortlist` — replaces `/dashboard` & `/saved`)
- **Goal & Primary Action:** Serve as the buyer's single home base for saved picks and preference-matched recommendations. Primary CTA: **`Compare selected`** (when >= 2 picks) or **`Explore projects`** (when empty).
- **Content Priority Order:** (1) Page header (`[Name]'s Shortlist` + compact Brief Summary chip with `Edit brief` & `Customize weights`), (2) Segmented sub-tabs: **`Your Picks (N)`** and **`Matched for You (N)`**, (3) Project Card Grid (showing Match %, RERA/Caution badge—never suppressed—and quick Compare + Remove actions), (4) Bottom secondary CTA **`Browse more projects`**.
- **Layout:**
  - *Mobile (`360px`):* Stacked header with scrollable brief chips, full-width 2-segment toggle, 1-col cards, `BottomNav` (`Shortlist` active).
  - *Desktop (`1440px`):* Header row with `Edit brief`, `Customize weights`, and `Compare shortlisted` buttons; 3-column card grid.
- **States:**
  - *Default:* Displays saved picks and auto-ranked matches cleanly separated; guest users see local picks + subtle non-blocking banner (`Sign up free to sync your shortlist across devices`).
  - *Loading:* Header skeleton + 6 card skeletons.
  - *Empty:* Distinct empty states for each tab (`No saved picks yet — tap the bookmark icon on any project` + **`Browse matched projects`**).
  - *Error:* API failure renders dedicated error card (`We couldn't load your shortlisted projects`) with **`Retry`** (`AUD-12`).
  - *Success:* Removing a project immediately shows a `6000ms` toast: **`Removed [Project Name]`** with an inline **`Undo`** button (`AUD-12`).
  - *Offline:* Shows cached shortlist cards + offline indicator.
  - *No permission:* Works for guests locally (`localStorage`); signing in merges local picks with Supabase seamlessly.
  - *Very long content:* `Your Picks` paginates cleanly beyond 12 cards (`Show more`).
- **Microcopy:**
  - H1: **`Your shortlist`**
  - Toast with Undo: *"Removed Lodha Panache from your shortlist."* + **`Undo`**
- **Interactions & Transitions:** Switching between `Your Picks` and `Matched for You` updates immediately (`150ms` fade); `Customize weights` opens the 7-factor importance drawer (relocated from old Onboarding Step 8) and live-re-ranks cards on save.
- **Accessibility:** `h1` -> `h2` per card; remove button `aria-label="Remove [Project Name] from shortlist"` (`44px` hit target); `aria-live` announces restoration on Undo.
- **Why It Is Better:** Eliminates the broken "Dashboard vs Saved vs Shortlist" 3-way naming/storage split (`AUD-09`), restores RERA/risk visibility on cards (`AUD-19`), and adds instant Undo & Error Retry (`AUD-12`).

---

### Screen 6: Side-by-Side Compare (`/compare`)
- **Goal & Primary Action:** Help buyers objectively compare **up to 4 shortlisted projects** on price, carpet area, Match %, personal loan fit, MahaRERA record, possession, and nearby essentials. Primary CTA: **`Talk to advisor about top pick`** (or **`Add projects to compare`** when < 2).
- **Content Priority Order:** (1) Page title + Toolbar (`Show differences only` toggle, `Share comparison`, `Add project`, `Clear all`), (2) Inline collapsible `My Finance Fit` strip (links to local `FinanceProfile`), (3) Sticky-header comparison matrix grouped by section (`Key Facts`, `Pricing & Loan Fit`, `Possession & RERA`, `Location & Nearby`, `Amenities`), (4) Per-column **`View dossier`** & **`Talk to advisor`** footer row.
- **Layout:**
  - *Mobile (`360px`):* Compact 2-column side-by-side viewport with smooth horizontal swipe + explicit `Prev / Next project` buttons when 3–4 projects are loaded; sticky 116px left label column.
  - *Desktop (`1440px`):* Full 4-column matrix with sticky header row, left label column (`220px`), `Best` highlight pills (`success` + check icon + text, never color alone).
- **States:**
  - *Default:* Up to 4 projects compared; `Best` lowest price/sq ft and highest Match % clearly labeled.
  - *Loading:* Column skeletons matching table layout.
  - *Empty:* Centered card (`Select 2 to 4 projects to compare side by side`) + quick-add chips from the user's Shortlist + **`Explore projects`**.
  - *Error:* Shared `?ids=` with invalid/archived projects shows dismissible notice (`1 project from this link is no longer available`) while still rendering valid ones.
  - *Success:* `Share comparison` copies canonical URL (supporting all 4 projects, fixing `AUD-14`) + toast **`Comparison link copied`**. `Clear all` triggers an **`Undo`** toast.
  - *Offline:* Cached compared projects remain fully inspectable offline; Finance math computes locally.
  - *No permission:* All comparison sections visible to guests (unlocking the 4-row blur wall from `AUD-05`) so buyers can actually evaluate trade-offs; `Ask AI to compare` prompts free sign-up.
  - *Very long content:* Amenities group collapses beyond 8 rows with **`Show all [N] amenities`** toggle; long project names clamp cleanly in sticky headers.
- **Microcopy:**
  - Toggle: **`Show differences only`**
  - Empty: *"Pick 2 to 4 projects to compare side by side"*
- **Interactions & Transitions:** Smooth horizontal drag/arrow scroll; `Diff only` filters rows instantaneously with count indicator (`Showing 11 of 24 rows that differ`).
- **Accessibility:** Proper `<table role="table">`, `<th scope="col">` and `<th scope="row">`, keyboard-scrollable wrapper (`tabIndex={0}`, `aria-label="Project comparison table"`), `Best` communicated via text + icon.
- **Why It Is Better:** Aligns the 4-project limit consistently across `CompareBar`, `/compare`, and shared URLs (`AUD-14`), unlocks genuine decision utility for guests (`AUD-05`), and adds Undo protection to Clear All.

---

### Screen 7: Home Loans Hub & Calculators (`/loans/*`)
- **Goal & Primary Action:** Let buyers compute true affordability (RBI LTV + FOIR + age cap), EMI, and 7-year bank total cost privately on their device — now 1-tap reachable on mobile. Primary CTA: **`Check my affordability`** / **`Browse homes in my budget`**.
- **Content Priority Order:** (1) `LoansSubnav` (`Hub`, `Affordability`, `EMI`, `Compare banks`, `Guides`), (2) Split Hero + Privacy badge (`Private by default — stays on this device, zero CIBIL pull`), (3) Interactive `EMI` / `Affordability` workbench with presets & sliders, (4) Ranked Bank Offers ledger (sortable by `7-yr total cost`, `Rate`, `EMI`, `Fees`) with mandatory `rate_as_of` date, source link, and `>45 days` stale warning badge preserved, (5) Eligibility & Document checklist (`Salaried` / `Self-Employed`), (6) FAQ accordion & Loan Advisor CTA.
- **Layout:**
  - *Mobile (`360px`):* Directly reachable via `Loans` tab in `BottomNav` (`AUD-03`); horizontally scrollable `LoansSubnav`; stacked calculator + live result card; bank offers rendered as crisp stacked comparison cards (not squished horizontal tables) on `< 768px`.
  - *Desktop (`1440px`):* 12-col split calculator (7-col inputs + 5-col sticky output summary); full bank offers table with `tabular-nums`.
- **States:**
  - *Default:* Pre-populated with sensible Pune example (₹50L loan, 20 yrs) or user's saved `FinanceProfile`.
  - *Loading:* Bank offer rows display shimmer skeleton while `GET /api/loan-products` resolves; local EMI math works instantly.
  - *Empty:* If no bank products match filters/admin rates not yet added, displays clear notice (`No live bank offers match these criteria yet — using indicative rate of 8.5%`) + **`Ask advisor for current bank quotes`**.
  - *Error:* Bank API failure keeps calculators working and shows inline warning banner (`Could not load live bank offers`) with **`Retry`**.
  - *Success:* Updating Finance Profile auto-saves locally with subtle inline status (`Saved on this device · Synced to Pricing & Compare`) + **`Explore homes under ₹1.35 Cr`** CTA.
  - *Offline:* Full EMI and Affordability math works 100% offline; bank offers show cached timestamp or offline note.
  - *No permission:* Publicly accessible with zero sign-up required.
  - *Very long content:* Bank offer list shows top 5 with **`Show all [N] bank offers`**; FAQs expand/collapse cleanly.
- **Microcopy:**
  - Privacy note preserved: *"Private by default: your income stays on this device. Zero impact on your CIBIL score."*
  - Stale rate badge preserved: *"Rate older than 45 days — verify before applying"*
- **Interactions & Transitions:** Instant real-time recalculation (`0ms` lag) on input/slider change; `tabular-nums` prevents digits from jittering while dragging.
- **Accessibility:** Every range slider paired with numeric input (`inputMode="numeric"`) and explicit `<label>`; bank cards/rows use semantic `<dl>` or `<table>`; accordion uses `aria-expanded` & `aria-controls`.
- **Why It Is Better:** Fixes complete mobile invisibility of `/loans` (`AUD-03`), turns cramped mobile bank tables into scannable cards, and bridges calculator output directly to filtered Explore listings.

---

### Screen 8: AI Advisor (`/advisor` — replaces `/ai-chat`)
- **Goal & Primary Action:** Answer specific Pune real-estate questions using Propcinity's verified RERA data while cleanly escalating complex needs to a human advisor. Primary CTA: **`Send question`** (members) / **`Create free account to ask`** (guests, after previewing real sample answers).
- **Content Priority Order:** (1) Compact chat header (`Propcinity Advisor` + remaining daily quota pill `5 / 5 left today` + `Talk to human advisor` + `Clear`), (2) Conversation stream (or for guests: 3 interactive read-only sample Q&A threads showing real RERA/locality depth), (3) Sticky message composer with 4 tap-to-ask preset chips.
- **Layout:**
  - *Mobile (`360px`):* Full-height flex container between `TopHeader` (`56px`) and `BottomNav` (`64px`) with keyboard-safe composer (`interactiveWidget: resizes-content`).
  - *Desktop (`1440px`):* Centered `max-w-3xl` editorial chat workspace with side panel showing user's active brief context (`3 BHK · Baner/Wakad · ₹1–1.5 Cr`) so users know what the AI sees.
- **States:**
  - *Default:* Welcome message + 4 Pune preset prompts; guests see interactive sample Q&As + clear free-account unlock banner (no blank lock wall).
  - *Loading:* Animated assistant typing skeleton (`aria-busy="true"`).
  - *Empty:* Initial welcome + 4 tappable starter prompts.
  - *Error:* Failed turn renders inline error bubble (`Could not reach advisor`) with **`Retry question`** button (never loses user's typed question).
  - *Success:* Renders structured response with clickable links to referenced Pune projects + **`Talk to human advisor`** escalation chip.
  - *Offline:* Composer disabled with clear inline notice (`AI Advisor needs an internet connection — your previous messages remain readable`).
  - *No permission:* Guests see sample Q&As and can tap **`Sign up free (5 questions/day)`** -> `/auth/signup?next=/advisor`; daily limit (`0 / 5 left`) clearly states reset time + offers **`Book free human advisor call`**.
  - *Very long content:* Scroll container preserves user scroll position when reading earlier messages (`shouldAutoScroll` only when near bottom); textarea auto-grows up to `120px`.
- **Microcopy:**
  - Daily limit indicator: *"4 of 5 daily questions left · Resets at midnight IST"*
  - Clear dialog: *"Clear this conversation? Your daily question count will not reset."* (`Cancel` / `Clear chat`)
- **Interactions & Transitions:** Focus-trapped clear confirmation dialog; `Enter` sends (`Shift+Enter` newline); clicking preset prompt submits cleanly.
- **Accessibility:** Message stream uses `role="log" aria-live="polite"`; clear dialog traps focus and returns focus to Clear button on `Esc`; composer has explicit `aria-label="Ask a property question"`.
- **Why It Is Better:** Replaces the cold guest lock wall with verifiable preview value (`AUD-20`) and clarifies what brief context the AI uses.

---

## Batch 3: Conversion, Auth, Account & System States

### Screen 9: 1-Step Advisor Consultation Sheet (`AdvisorSheet` — unifies `LeadQualificationSheet` & `CallbackRequestSheet`)
- **Goal & Primary Action:** Convert an informed buyer into a qualified advisor consultation in **one frictionless step** without re-asking information they already entered. Primary CTA: **`Request advisor call`**.
- **Content Priority Order:** (1) Header (`Talk to a Pune Advisor` + project/source context + `Zero buyer brokerage` pill + `44px` Close `X`), (2) Prefilled brief context summary strip (`3 BHK · ₹1–1.5 Cr · Within 1 yr` + **`Change details`** accordion revealing the 4 qualification selects only if needed), (3) Required fields: `Full name`, `Mobile number (+91)`, `Preferred call slot` (3 large tap pills: `Morning 9–12`, `Afternoon 12–4`, `Evening 4–7`), (4) Optional unchecked-by-default Finance Summary consent checkbox (`financeConsent` — preserved verbatim in intent), (5) Primary CTA + clear privacy reassurance ("Builders only receive your details if you ask us to enquire").
- **Layout:**
  - *Mobile (`360px`):* Vaul bottom sheet (`rounded-t-[20px]`, max-height `92dvh`, sticky submit footer).
  - *Desktop (`1440px`):* Centered modal dialog (`max-w-lg`, `512px` wide — fixing the full-width 1440px bottom strip in `AUD-10`).
- **States:**
  - *Default:* Prefills Name, Phone, Timeline, Purpose from local brief / Supabase profile.
  - *Loading:* Submit button shows spinner (`Requesting call...`), inputs locked to prevent double submission.
  - *Empty:* When opened without a prior brief, shows compact inline timeline/budget pills directly inside the 1-step layout.
  - *Error:* Inline field errors under `Full name` / `Mobile number` (`aria-invalid="true"`, `aria-describedby`); HTTP `409` displays calm info state (`You already requested a call for this project — an advisor will reach out during your chosen slot`) instead of harsh failure toast.
  - *Success:* Clear confirmation state showing advisor SLA (`Expected callback: Today, 4–7 PM`), selected project, and **`Done`** button (auto-close optional or user-controlled so users aren't cut off mid-read).
  - *Offline:* Inline banner (`You appear offline — reconnect to send your request; your details are saved in this form`).
  - *No permission:* Open to both guests and signed-in buyers.
  - *Very long content:* Long project name wraps to 2 lines cleanly; sheet body scrolls internally while header & primary button stay anchored.
- **Microcopy:**
  - Finance opt-in checkbox (unchecked by default, preserving business/privacy rule): *"Share a rounded summary of my finance plan (estimated loan, EMI band, and credit band — never my exact income) with my Propcinity advisor."*
  - Inline phone error: *"Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9."*
- **Interactions & Transitions:** `200ms` sheet rise / modal fade; focus trapped inside dialog; `Esc` closes cleanly unless submitting.
- **Accessibility:** Proper `<Drawer.Title>` / `aria-labelledby` (`AUD-10`); inline `role="alert"` validation errors; `autoComplete="name"` & `autoComplete="tel-national"`; all inputs `>= 44px` height and `16px` font on mobile.
- **Why It Is Better:** Halves form steps (2 steps -> 1 step), removes redundant dropdown interrogation, adds accessible inline validation, fixes full-width desktop drawer stretching, and preserves every required lead field & consent safeguard (`AUD-10`).

---

### Screen 10: Sign Up / Sign In (`/auth/signup`, `/auth/signin`)
- **Goal & Primary Action:** Offer a calm, transparent account flow when the buyer chooses to sync their shortlist/brief across devices or unlock AI Advisor. Primary CTA: **`Create free account`** / **`Sign in`**.
- **Content Priority Order:** (1) Contextual return cue (`Sign up to sync your 3 shortlisted projects` when redirected from a feature), (2) Top segmented tab toggle (`Create account` | `Sign in`) so guests never get stranded on the wrong auth page (`AUD-02`), (3) **`Continue with Google`** primary social button, (4) Email + Password + Full Name form (**mobile phone made optional at sign-up**—captured only when booking an advisor call, `AUD-20`), (5) Explicit Terms/Privacy consent note, (6) Trust sidebar on desktop (`Zero brokerage`, `RERA-first`, `No unsolicited calls`).
- **Layout:**
  - *Mobile (`360px`):* Centered clean surface card with visible `Back to previous page` link at top.
  - *Desktop (`1440px`):* Existing 12-col Editorial split card (`5-col dark ink trust panel + 7-col form`).
- **States:**
  - *Default:* Clean form with password visibility toggle (`44px` target) and live 8-character requirement hint.
  - *Loading:* Button spinner (`Creating account...` / `Redirecting to Google...`); disables duplicate clicks.
  - *Empty:* Submitting blank fields highlights inline field errors immediately.
  - *Error:* Top `role="alert"` banner + inline field error (`That email is already registered — Sign in instead` with direct link).
  - *Success:* Merges any local Guest Buyer Brief & Shortlist into Supabase immediately after auth, then redirects to `next` (validated via `safeInternalPath`).
  - *Offline:* Shows inline alert (`Sign-in requires an internet connection. You can still browse your local shortlist.`).
  - *No permission:* Already signed-in users redirect cleanly to `/shortlist`.
  - *Very long content:* Long email addresses scroll cleanly inside input; error messages wrap naturally.
- **Microcopy:**
  - Heading: **`Save & sync your shortlist`** (when arriving from Shortlist) or **`Create your free account`**
  - Optional phone hint: *"We only ask for your mobile number if you request an advisor call."*
- **Interactions & Transitions:** Switching `Create account` <-> `Sign in` preserves typed email address so users don't retype it.
- **Accessibility:** `h1` page heading; every input has explicit `<label>`, `autoComplete`, and `aria-describedby` for hints/errors; password toggle has `aria-label="Show password"` / `"Hide password"`.
- **Why It Is Better:** Eliminates accidental landing on Sign In when clicking "Get started free" (`AUD-02`) and removes premature phone capture friction (`AUD-20`).

---

### Screen 11: Account, Brief & Privacy (`/account` — unifies `/profile`, `/profile/personal-info`, `/profile/preferences`, `/profile/privacy`)
- **Goal & Primary Action:** Let users inspect and edit their Buyer Brief, Match % weights, personal contact info, privacy consents, and Light/Dark theme in one place — with zero broken links. Primary CTA: **`Save changes`** (within active tab).
- **Content Priority Order:** (1) Compact identity header (Initials badge, Name, Email/Phone), (2) 3 inline tabs: **`Buyer Brief & Weights`** | **`Personal Info`** | **`Privacy & Appearance`**, (3) Active tab content with inline editing (no jumping to broken `/onboarding?step=N` routes!), (4) Sign Out button at bottom.
- **Layout:**
  - *Mobile (`360px`):* Single-column layout, horizontally scrollable 3-tab strip (`44px` height), stacked editable cards.
  - *Desktop (`1440px`):* `max-w-3xl` centered container with 2-column brief cards + inline edit drawer/form.
- **States:**
  - *Default:* Displays accurate dynamic purpose copy (`Home for family: prioritizes locality & amenities` / `Investment: prioritizes yield & value/sq ft` / `Balanced`, fixing hardcoded copy in `AUD-16`).
  - *Loading:* Profile skeleton while Supabase hydrates.
  - *Empty:* If no brief set yet, shows inline **`Start 60-second brief`** card inside `Buyer Brief & Weights`.
  - *Error:* Failed Supabase save retains local edits, displays `role="alert"` banner (`Could not sync changes to cloud`) with **`Retry sync`**.
  - *Success:* Inline toast **`Preferences updated — Shortlist re-ranked`**; Light/Dark theme toggle updates immediately and persists.
  - *Offline:* Read-only notice on cloud privacy actions; theme & local brief edits remain usable.
  - *No permission:* Guests visiting `/account` see a clean guest preferences view (editing their local Brief & Theme) plus a prompt to **`Sign up to sync across devices`**.
  - *Very long content:* Multi-locality lists wrap cleanly as chips; long emails wrap with `break-all`.
- **Microcopy:**
  - Reset confirmation modal (`AUD-16`): *"Reset your buyer brief? This clears your saved city, budget, and Match % preferences across devices."* (**`Cancel`** / **`Reset brief`**)
- **Interactions & Transitions:** Inline section edit replaces broken `?step=` links (`AUD-01`); Reset requires explicit confirmation modal and syncs deletion to Supabase.
- **Accessibility:** `h1` = `Account & preferences`; `role="tablist"` for the 3 tabs; theme selector uses `role="radiogroup"` (`Light`, `Dark`, `System`); confirmation modal traps focus.
- **Why It Is Better:** Fixes all 4 broken Severity-4 edit links (`AUD-01`), ends orphaned `/profile/personal-info` and `/profile/preferences` pages, adds confirmation + cloud sync to Reset (`AUD-16`), and gives users Light/Dark mode control (`AUD-18`).

---

### Screen 12: Offline, Error & Cookie Consent (`/offline`, Error Boundary, `CookieBanner`)
- **Goal & Primary Action:** Keep users oriented and in control during network loss, unexpected failures, or first-visit cookie choices — with zero UI traps. Primary CTA: **`Retry connection`** / **`Accept all`** or **`Essential only`** (equal clarity, no dark patterns).
- **Content Priority Order:**
  - `/offline`: Single `<section>` inside `AppChrome`'s `<main>` (no nested `<main>`, `AUD-15`), WifiOff icon, plain explanation, **`Retry connection`**, secondary **`Open cached shortlist`**.
  - `CookieBanner`: Fixed at `z-[70]` with safe-area offset above `BottomNav` (`AUD-04`); plain-English copy + 3 clear actions (`Accept all`, `Essential only`, `Manage preferences`); modal `Cancel` ALWAYS closes the modal cleanly back to the banner (never a dead click, `AUD-04`).
- **Layout:** Responsive centered card (`max-w-md`) on mobile & desktop; banner collapses cleanly to stacked buttons at `360px` with `>= 44px` height.
- **States:** All 8 states handled cleanly (including `Offline` auto-listening to `window.addEventListener('online')` to show a live `"You're back online — Reload"` banner, and `Error` displaying a support reference without raw stack traces).
- **Accessibility:** Single `<main id="main-content">` landmark per page (`AUD-15`); cookie modal traps focus, closes on `Esc`, and never pre-ticks Analytics or Functional switches (preserving zero dark patterns).
- **Why It Is Better:** Eliminates the Severity-4 cookie modal `Cancel` trap & `BottomNav` collision (`AUD-04`) and fixes invalid nested `<main>` landmarks (`AUD-15`).

---

### Checkpoint — Phase 7a Complete
- **Decided:** Specified all 12 core buyer screens in 3 tracked batches with full Appendix C coverage (goal, primary action, priority order, mobile/desktop layout, all 8 states, microcopy, interactions, accessibility, and rationale).
- **Next:** Phase 7b — Build the self-contained, responsive, clickable HTML/CSS/JS prototype (`docs/ux-redesign/prototype/index.html`) using the exact Phase 6 tokens, and verify all links and the `360px` mobile width.
