# Propcinity Chart

- **Product:** Propcinity — buyer-first real estate decision intelligence platform for Pune (Match % scoring, MahaRERA verification, total cost & home loan math, zero buyer brokerage).
- **Platforms & stack:** Web (Next.js 16 App Router, React 19, Tailwind CSS v3, TypeScript, self-hosted `next/font/local`).
- **Top tasks:**
  1. Understand Propcinity's Match % & zero-brokerage model on `/` and start onboarding or explore scored projects.
  2. Filter, inspect, shortlist, and compare Pune projects across `/explore`, `/projects/[slug]`, `/dashboard`, `/compare`, and `/loans`.
- **Brand decisions:**
  - Brand accent: `#FF4500` vermilion-orange with WCAG AA button/text pair `#C93600` (`--primary-strong`, 5.31:1 on `#FFFFFF`).
  - Architectural Editorial visual world: warm limestone ground (`#F7F5F0`), crisp white cards (`#FFFFFF`), architectural charcoal ink (`#161513`), hairline borders, crisp 6px–16px radii.
  - Self-hosted typography: `Bricolage Grotesque` (display), `Hanken Grotesk` (body/UI), `JetBrains Mono` (measurements, prices, RERA IDs, tabular rates).
- **Accepted exceptions:**
  - `default-lucide`: `app/globals.css` enforces a global architectural stroke weight (`svg.lucide { stroke-width: 1.75; }`) across all Lucide icons.
