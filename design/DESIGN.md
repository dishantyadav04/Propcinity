# Propcinity Consulting Platform — Design System

> Generated from Part 3.1 of the Propcinity Consulting Platform Build Prompt Pack and registered in Stitch (`projects/15211778001807220861`, design system `assets/15523390458015160270`).

## 1. Visual Philosophy & Tone
Propcinity is a Pune home-buying consulting platform. It must feel like a trusted human advisor, never a classifieds or property portal.
- **Aesthetic**: Modern consumer-app polish — calm, confident, generous whitespace, big readable numbers, one primary action per screen.
- **Tone**: Plain language, transparent, no jargon, no hype, no guaranteed returns. Zero emoji in code or UI strings.
- **Business Model Honesty**: Free for buyers; never show pricing tiers, commission figures, or fee structures. Commission is never an input to ranking, scoring, or advisor guidance.
- **Evidence First**: Every locality metric carries a data-source footnote (`Source: <Name>, updated <DD Mon YYYY>`). Future values are always shown as Low / Base / High ranges with assumptions. Verification opinions clearly credit a human licensed advocate.

## 2. Color Palette (Light Mode)
| Token | Hex / Value | Usage |
|---|---|---|
| `--bg-canvas` | `#FAFAF8` | Page background (warm off-white) |
| `--bg-surface` | `#FFFFFF` | Primary cards, sheets, inputs, tables |
| `--bg-raised` | `#F5F4F0` | Secondary surfaces, stat tiles, subtle containers |
| `--bg-dark` | `#141414` | High-contrast verdict banners, dark advisor bars |
| `--primary` | `#FF4500` | Primary CTA, active accents, score highlight |
| `--primary-tint` | `#FFF1EC` | Soft orange highlight surface, active chips |
| `--text-primary` | `#141414` | Primary headings, big numbers, primary body |
| `--text-secondary` | `#525252` | Supporting copy, table cells, subtitles |
| `--text-muted` | `#6B6B6B` | Captions, metadata, data-source footnotes |
| `--success` | `#16A34A` | Verified green status, "why it fits" chips, green readiness |
| `--warning` | `#D97706` | Amber status, "watch out" chips, stale data warnings |
| `--danger` | `#DC2626` | Red verification flag, score cap warnings, SLA breach |
| `--border-hairline` | `rgba(20, 20, 20, 0.08)` | Hairline borders and dividers (no heavy borders) |

## 3. Typography
- **Headings & Big Numbers**: `Syne` (weights 700, 800). Tight tracking (`-0.02em` to `-0.03em`) for confident editorial impact and instantly scannable INR budgets and 0–100 scores.
- **Body, Labels & Controls**: `Plus Jakarta Sans` (weights 400, 500, 600, 700). Clean, legible geometric sans-serif with tabular numerals (`font-variant-numeric: tabular-nums`) for financial figures.
- **Type Scale**:
  - `display-lg`: `40px` / `46px` — Syne 800 (Hero headline, Budget result figure)
  - `headline-lg`: `28px` / `34px` — Syne 700 (Section headers, Page titles)
  - `headline-md`: `20px` / `28px` — Syne 700 (Card headers, Verdict titles, Stat numbers)
  - `body-lg`: `16px` / `26px` — Plus Jakarta Sans 400/500 (Primary reading copy, stepper questions)
  - `body-md`: `14px` / `22px` — Plus Jakarta Sans 400/500 (UI copy, table rows, chips)
  - `caption-sm`: `12px` / `18px` — Plus Jakarta Sans 500/600 (Data-source footnotes, metadata, uppercase badges)

## 4. Shape, Spacing & Elevation
- **Border Radius**: `8px` (inputs, small buttons, tags), `12px` (cards, tiles, dropdowns), `16px` (feature panels, drawers), `24px` (bottom sheets, hero modules), `9999px` (pill chips and status badges).
- **Elevation**: Soft layered shadows (`0 1px 2px rgba(20,20,20,0.04), 0 8px 24px rgba(20,20,20,0.05)`) paired with `1px solid rgba(20,20,20,0.08)` hairlines. Never use heavy borders.
- **Density**:
  - Buyer surfaces: mobile-first with desktop adaptation, generous whitespace, bottom sheets (`vaul`), single primary action per screen.
  - Advisor & Admin surfaces: desktop-first, denser, keyboard-friendly scannable tables and 3-column workspaces using the exact same color/type tokens.

## 5. Core Component Inventory
1. **Buttons**
   - `Primary`: `#FF4500` fill, `#FFFFFF` text, `12px` radius, `min-h-[44px]`.
   - `Secondary`: `#FFFFFF` surface, `#141414` text, `1px solid rgba(20,20,20,0.08)` hairline, hover `#F5F4F0`.
   - `Ghost`: transparent background, `#141414` or `#525252` text, hover `#F5F4F0`.
2. **Chips**: Neutral (`#F5F4F0`), selected (`#FFF1EC` / `#FF4500`), positive fit (`#DCFCE7` / `#166534`), watch-out (`#FEF3C7` / `#92400E`).
3. **Score Ring (0–100)**: Circular SVG stroke meter with centered `Syne` 800 numeral. Green `>= 75`, Amber `60–74`, Red `< 60` (and visibly capped at `60` if any red locality/legal risk flag exists).
4. **Low / Base / High Range Bar**: Horizontal range track showing Low, Base (highlighted pin), and High figures with an explicit assumptions footnote. Never guaranteed returns.
5. **Stat Tile**: `#F5F4F0` or `#FFFFFF` card (`12px` radius, hairline border) with `12px` muted label and `28px` `Syne` figure.
6. **Advisor Card**: Avatar, full name, role badge, cities & languages chips, short bio, and direct consultation CTA.
7. **Progress Timeline**: Ordered consulting stages (`Profile -> Shortlist -> Advisor -> Verify -> Book -> Loan -> Registration -> Tracking -> Handover`) with completed, active (`#FF4500`), and upcoming markers.
8. **Bottom Sheet**: Mobile drawer (`vaul`) with `24px` top radius, drag handle, sticky header, and single primary footer CTA.
9. **Stepper**: Full-focus single-question screen with top progress bar, back button, large `48px+` tap targets, INR formatting, and "Skip for now".
10. **Chat Bubbles**: Buyer (`#141414` dark surface or `#FFF1EC` tint), Human Advisor (`#FFFFFF` hairline card with advisor identity), AI Assistant (`#F5F4F0` surface with permanent "AI assistant — not legal or tax advice" label).
11. **Status Pills**: Green (`Verified` / `Ready`), Amber (`Caution` / `Review Needed`), Red (`Risk Flag` / `Hold`).
12. **Data-Source Footnote**: `12px` muted caption (`Source: MahaRERA / PMC DP, updated 12 Nov 2026`) with amber stale indicator when data passes freshness threshold.

## 6. Accessibility & Motion Rules
- Minimum `4.5:1` text contrast across all pairings.
- Visible keyboard focus ring (`2px solid #FF4500`, `2px` offset).
- Skeletons instead of spinners for loading states.
- Respect `prefers-reduced-motion` via `lib/motion.ts`.
- Zero emoji in code or UI strings (`npm run check:no-emoji`).
