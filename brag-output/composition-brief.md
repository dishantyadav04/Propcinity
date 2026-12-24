# Composition Brief: Propcinity (60s Introduction for New Users & Investors)

## Objective
Create a 60-second polished Architectural Editorial introduction video for **Propcinity** (`propcinity.in`) designed for both **new homebuyers** and **investors**, built directly from Propcinity's real design system, self-hosted fonts, logos, and working-app UI screens.

## Output
- Composition directory: `brag-output/composition/`
- Work artifacts (frames, stems, render scripts): `brag-output/work/`
- Rendered video: `brag-output/brag.mp4` (1920×1080, 30fps, H.264 `yuv420p`, AAC audio, `+faststart`, poster baked into frame 0)
- Poster image: `brag-output/brag.jpg`
- Share copy: `brag-output/share-copy.txt`

## Source Material
- Project root: `d:\Propcinity`
- Primary files read: `README.md`, `package.json`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `app/about/page.tsx`, `app/brief/page.tsx`, `app/compare/page.tsx`, `app/loans/page.tsx`, `app/ai-chat/page.tsx`, `components/onboarding/UserIntentForm.tsx`, `components/property/MatchBreakdown.tsx`, `components/property/CostOfOwnershipPanel.tsx`, `components/home/HomeStats.tsx`, `components/brand/BrandLogo.tsx`, `docs/ux-redesign/03-design-system.md`.
- Product name: **Propcinity**
- Core grounded copy used verbatim or directly adapted:
  - "We don't show more properties — we help you choose the right one."
  - "Choose the right property with verified facts, not listing noise."
  - "No sign-up required to filter, score Match %, or check loan eligibility."
  - "Builders pay us. Buyers pay ₹0."
  - "Your shortlist is ranked solely by preference fit."
  - "Comfortable: this EMI fits well within your income."
  - "Stays on this device. Never sent to our servers."
  - "One dedicated channel partner · Negotiation through possession."

## Visual Identity
- Light canvas: `#F7F5F0` + 48px `architectural-grid` (`rgba(22, 21, 19, 0.05)`)
- Surface / Raised: `#FFFFFF` / `#EFECE4`
- Dark architectural ink: `#161513`
- Brand accent: `#FF4500` (wordmark/bars) and `#C93600` (AA primary CTA/text on light)
- Semantic success: `#15803D` / `#ECFDF5` (light), `#4ADE80` / `rgba(74,222,128,0.14)` (dark)
- Typography (copied directly from `app/fonts/`):
  - Display: `Bricolage Grotesque` (`bricolage-grotesque-latin.woff2` + `latin-ext.woff2`)
  - Body: `Hanken Grotesk` (`hanken-grotesk-latin.woff2` + `latin-ext.woff2`)
  - Mono: `JetBrains Mono` (`jetbrains-mono-latin.woff2` + `latin-ext.woff2`, `tabular-nums`)
- Logos (copied directly from `public/`): `logo.png`, `logo-light.png`
- Strict rule: **Zero emojis** (consistent with Propcinity's `check:no-emoji` policy).

## Technical Execution (`/brag-slim` deterministic renderer + `/brag` bundled audio)
- **Deterministic frame-by-frame HTML/CSS/JS composition** in `brag-output/composition/index.html`, where `window.renderFrame(t)` renders every frame as a pure function of timestamp `t` (`0.000s` to `59.967s`, 1,800 frames at 30fps).
- Inactive scenes hidden with `display: none` (never `visibility: hidden`).
- Transitions staggered (old content exits cleanly or wipes/dips through background — never muddy double-exposure crossfades).
- **Audio-reactive data:** Per-frame RMS energy extracted from `happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` embedded as `assets/audio-envelope.json` and sampled by `renderFrame(t)` to modulate subtle warm ambient glow & card border presence.
- **Audio mix:** Bundled `vol-12` music bed (109.96 BPM) mixed with beat-aligned low-HF-risk Kenney SFX (`impactSoft_medium_001.ogg`, `click_003.ogg`, `ui/click2.ogg`, `card-slide-1.ogg`, randomized `keyboard/keypress-*.wav`, `impactBell_heavy_000.ogg`) into `brag-output/work/soundtrack.wav` at 48kHz stereo, then muxed with rendered PNG frames via temporary `ffmpeg-static` into H.264 `yuv420p` MP4.
- **Visual QA gate:** Before full render, capture and inspect settled stills from every scene PLUS exact mid-transition boundary stills to verify zero overflow, zero text collisions, and high WCAG contrast.
- **Poster gate:** Extract the strongest settled frame to `brag-output/brag.jpg` and bake it cleanly as frame 0 of `brag-output/brag.mp4` without altering frame count or audio sync.
