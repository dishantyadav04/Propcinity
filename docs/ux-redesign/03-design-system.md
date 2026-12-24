# Propcinity UX Redesign — Phase 6: Design System (Appendix B)

**Brand Strategy:** Preserve Propcinity's distinctive **Architectural Editorial** visual language (warm limestone canvas, deep architectural ink, vermilion-orange anchor, crisp hairlines, tabular numbers, zero emojis) while completing the missing Dark Mode palette (`AUD-18`), unifying hover/focus tokens (`AUD-21`), standardizing the type scale, enforcing 44px mobile touch targets (`AUD-17`), and introducing a strict z-index stack (`AUD-04`, `AUD-08`).

**Token Files:**
- CSS variables: [tokens.css](file:///d:/Propcinity/docs/ux-redesign/tokens.css)
- JSON tokens: [tokens.json](file:///d:/Propcinity/docs/ux-redesign/tokens.json)

---

## 1. Foundations & Tokens

### 1.1 Colour System (Light & Dark)
All text/surface pairings are calibrated for WCAG 2.2 AA (>= 4.5:1 normal text, >= 3:1 large text and UI components). Never use colour alone to communicate RERA status, Match % tier, or funding verdict — always pair with text + icon.

| Role | Light Value | Dark Value | Usage |
|---|---|---|---|
| `primary` | `#C93600` (on `#FFFFFF` text) | `#FF6A33` (on `#161513` text) | Primary actions, active selections, focus ring |
| `primary-hover` | `#A82C00` | `#FF8252` | Primary hover (replaces scattered `#AE2E00`/`#AD2E00`) |
| `primary-subtle` | `#FFF0EB` | `rgba(255,106,51,0.16)` | Selected option tint, active compare chip |
| `background` | `#F7F5F0` | `#121110` | Page canvas |
| `surface` | `#FFFFFF` | `#1B1A18` | Cards, panels, inputs, sheets |
| `surface-raised` | `#EFECE4` | `#262421` | Table headers, secondary panels, skeletons |
| `text-primary` | `#161513` | `#F5F2EC` | Headings, prices, primary labels |
| `text-secondary` | `#4A4742` | `#C5BFB4` | Body copy, descriptions |
| `text-muted` | `#5E5A53` *(darkened from `#66625B` for extra contrast margin on limestone)* | `#9E988C` | Captions, metadata, timestamps |
| `border` / `border-strong` | `rgba(22,21,19,0.12 / 0.24)` | `rgba(245,242,236,0.12 / 0.24)` | Hairlines & interactive borders |
| `success` / `subtle` | `#15803D` / `#ECFDF5` | `#4ADE80` / `rgba(74,222,128,0.14)` | RERA verified, Strong match, Funding ready |
| `warning` / `subtle` | `#B45309` / `#FEF3C7` | `#FBBF24` / `rgba(251,191,36,0.14)` | Caution flags, Stale rate (>45d), Tight budget |
| `error` / `subtle` | `#B91C1C` / `#FEF2F2` | `#F87171` / `rgba(248,113,113,0.15)` | Validation errors, Litigation/RERA blocks, Destructive actions |

### 1.2 Typography
- **Families (2 primary + numeric mono):**
  - Display headings: **Bricolage Grotesque** (weights 600–800, tracking `-0.025em`)
  - UI & Body: **Hanken Grotesk** (weights 400–700)
  - Numeric/Currency/RERA IDs: **JetBrains Mono** (with `font-variant-numeric: tabular-nums` enforced globally so ₹ prices align cleanly in tables and calculators)
- **Scale:** `12px` (caption/badge) · `14px` (compact UI/labels/table cells) · **`16px` (body default, minimum mobile input size to prevent iOS auto-zoom)** · `20px` (card/section heading) · `24px` (page title / key price) · `32px` (hero display, scaling up to 48px on 1440px desktop landing).

### 1.3 Spacing, Radius, Elevation, Motion & Breakpoints
- **Spacing (4px base):** `4`, `8`, `12`, `16`, `24`, `32`, `48` (`--space-1` through `--space-12`).
- **Radius:** `6px` (`xs` buttons/chips/inputs), `10px` (`sm` inner boxes), `12px` (`md` cards), `16px` (`lg` modals/dossiers), `20px` (`xl` mobile bottom sheets).
- **Elevation:** Flat-first hairline borders (`--border`) at rest; `--shadow-sm` for cards, `--shadow-md` on hover, `--shadow-lg` for floating bars, dropdowns, and sheets.
- **Motion:** `150ms` (button/chip state), `200ms` (tab switches, sheet enter), `250ms` (drawer slide). Easing: `cubic-bezier(0.22, 1, 0.36, 1)`. Under `prefers-reduced-motion: reduce`, all durations collapse to `1ms` and translations are disabled.
- **Breakpoints:** `360px` (small mobile baseline), `768px` (tablet / desktop nav switch), `1024px` (2-col project dossier + sticky sidebar), `1440px` (max container `1200px` centered).
- **Platform Conventions (Responsive Web + PWA):**
  - Minimum interactive target `44×44px` on iOS/Web and `48dp` rhythm on mobile bottom navigation (`--touch-target-min: 44px`).
  - Safe-area padding (`env(safe-area-inset-bottom)`) on `BottomNav`, mobile sheets, and `CompareBar`.
  - Native mobile keyboard attributes (`inputMode="numeric"`, `type="tel"`, `enterKeyHint="search"`, `autoComplete="tel-national"`).

---

## 2. Core Components & State Matrix

Every component below defines all 7 required states (`default`, `hover`, `focus`, `pressed`, `disabled`, `loading`, `error`).

| Component | Default | Hover | Focus (`:focus-visible`) | Pressed (`:active`) | Disabled | Loading | Error |
|---|---|---|---|---|---|---|---|
| **1. Button** *(Primary, Secondary, Ghost, Danger; min-h 44px)* | Primary: `--color-primary` fill, inverse text; Secondary: `--color-surface` + `--color-border-strong` | Primary: `--color-primary-hover`; Secondary: border `--color-text-primary` + `--color-surface-raised` | `2px solid --color-focus-ring`, `2px` offset | `translateY(1px)` + `--color-primary-pressed` | `opacity: 0.48`, `cursor: not-allowed`, no hover | Inline `16px` spinner + `aria-busy="true"`, label preserved ("Submitting...") | Transitions to error toast or adjacent inline `role="alert"` message; button re-enables for retry |
| **2. Input** *(Text, Search, Tel `+91`, Currency ₹)* | `--color-surface`, `1px solid --color-border-strong`, `16px` text on mobile, `min-h: 44px`, visible `<label>` above | Border darkens to `--color-text-secondary` | Border `--color-focus-ring` + `3px` subtle focus halo | Caret active, background stays `--color-surface` | `--color-surface-raised`, muted text, `cursor: not-allowed` | Trailing `16px` spinner (e.g., live locality search) | Border `--color-error`, `aria-invalid="true"`, inline helper text in `--color-error` with icon linked via `aria-describedby` |
| **3. Select** *(Native select on mobile; custom listbox with arrow keys on desktop)* | Matches Input geometry (`min-h: 44px`), trailing chevron icon | Border darkens | `2px` focus ring; `Space`/`Enter`/`ArrowDown` opens menu | Trigger tinted `--color-surface-raised`; active option highlighted | `opacity: 0.5`, non-interactive | Shows `"Loading options..."` with disabled state | Border `--color-error` + inline error caption below |
| **4. Checkbox / Radio / Option Chip** | `20px` visual control inside `44px` hit area (or full-width `48px` tap card/chip); unchecked `--color-surface` | Border `--color-primary` | `2px` focus ring around visual box/chip | Slight subtle tint `--color-primary-subtle` | `opacity: 0.45`, muted label | Inline spinner on async preference toggle | `--color-error` border + inline message ("Please confirm consent to continue") |
| **5. Project Card** | `--color-surface`, `1px solid --color-border`, `--shadow-sm`, 16:10 photo, RERA pill, Match %, Starting price, 1 clean fact strip, Compare + View Dossier buttons | Border `--color-border-strong`, `--shadow-md` (no layout-shifting scale) | Focus ring on card link and each independent button | Subtle border highlight on tap | Dimmed (`opacity: 0.6`) if project archived/unavailable | Skeleton shimmer card matching exact 380px height (zero CLS) | Broken photo falls back to architectural placeholder with project initials; never shows broken icon |
| **6. Navigation** *(TopHeader, 5-tab BottomNav, 5-tab Project Bar, Loans Subnav)* | Inactive items `--color-text-secondary`; active item `--color-text-primary` + `2px` `--color-primary-accent` bar + `aria-current="page"` | Text `--color-text-primary` + subtle background on desktop | `2px` focus ring inset cleanly inside bar | Brief tint feedback (`150ms`) | Unavailable tab shows lock icon + clear label (never silent dead click) | Top thin progress indicator or skeleton pill while auth resolves (never flashes wrong Guest/User tabs) | Offline badge in header when `navigator.onLine === false` |
| **7. Modal / Bottom Sheet** *(Vaul sheet `< 768px`, centered `max-w-lg` modal `>= 768px`)* | Scrim `rgba(0,0,0,0.6)`, `--color-surface`, drag handle on mobile, mandatory `Drawer.Title`/`aria-labelledby`, `44px` close `X` | Close button fills `--color-surface-raised` | Focus trapped inside dialog; `Esc` closes and restores trigger focus | Dragging sheet tracks thumb smoothly (`200ms` settle) | Submit button disabled until required fields pass; backdrop click locked during active submit | Form controls read-only + submit spinner | Inline alert banner at top of form (`role="alert"`) + field errors; sheet stays open with user input intact |
| **8. Toast** *(Bottom-center desktop, above BottomNav on mobile, `z: 65`)* | `--color-surface-inverse` with inverse text, `4000ms` duration (`6000ms` when containing Undo), visible close `X` | Pauses auto-dismiss timer on hover/focus | Action button (e.g., `Undo`) & close `X` keyboard focusable | Undo button triggers immediate state restore | N/A | Persistent loading toast updates in place on resolve | `--color-error` left accent + error icon + clear recovery copy |
| **9. Table / Comparison Matrix** *(Compare & Bank Offers)* | Sticky left label column + sticky project header row; crisp `--color-border` dividers; `tabular-nums`; `"Best"` badge (`success` + icon + text) | Row tint `--color-surface-raised` | Horizontal scroll container `tabIndex={0}` keyboard scrollable + focusable controls | Active sort header updates `aria-sort` | Excluded/N/A cells display `—` with `sr-only` "Not provided" | Shimmer rows preserving column widths | Inline retry banner inside table container; keeps already-loaded columns visible |
| **10. Empty State** | Centered card (`max-w-md`), `48px` subtle icon badge, concise `h2`, 1–2 sentence plain-English explanation, 1 primary CTA | Primary CTA hover | Primary CTA focus ring | Primary CTA active press | N/A | Replaced by matching skeleton while initial fetch runs | Distinct **Error State** variant with alert icon, plain explanation of what failed, and **Retry** button (never disguises API failure as "No projects yet") |

---

### Checkpoint — Phase 6 Complete
- **Decided:** Authored complete Light & Dark token sets ([tokens.css](file:///d:/Propcinity/docs/ux-redesign/tokens.css), [tokens.json](file:///d:/Propcinity/docs/ux-redesign/tokens.json)) and full 7-state specifications for all 10 required components.
- **Next:** Phase 7 — High-fidelity screen specifications (in batches of 4 screens with a tracker table) and building + testing the clickable responsive HTML/CSS/JS prototype.
