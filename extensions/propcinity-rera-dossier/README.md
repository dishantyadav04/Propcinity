# Propcinity RERA Dossier — Chrome Extension

Chrome Manifest V3 extension styled to match **propcinity.in** (including the Propcinity `PC` favicon mark, wordmark, and light/dark architectural editorial themes) that detects Maharashtra RERA numbers on property portals (MagicBricks, Housing.com, 99acres, and any other site) and renders a **summarized Propcinity RERA dossier** right on the listing page.

## Install (unpacked)

1. Start the Propcinity app so the lookup API is reachable (production: `https://www.propcinity.in`, local: `http://localhost:3000`):

   ```bash
   npm run dev
   # or: npm run build && npm start
   ```

2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this `extensions/propcinity-rera-dossier/` folder.
5. Pin **Propcinity RERA Dossier** from the Extensions menu for quick access.

## Smart "Open / View Full" Routing

- **Project listed on Propcinity.in**: Clicking **View Project on Propcinity ↗** (or any section link) opens the project directly on `propcinity.in/projects/<slug>?reraId=<id>&reraTab=<tab>#rera`.
- **Project not listed on Propcinity.in**: Clicking **Open Full RERA Dossier ↗** opens the standalone Propcinity RERA verification page at `propcinity.in/rera/<reraId>?tab=<tab>`, where anyone can also inspect other external RERA numbers.

## Settings

Open **Settings** from the toolbar popup (or `chrome://extensions` → Details → Extension options):

- **Propcinity / Dossier Website URL** — defaults to `https://www.propcinity.in` with a one-click preset for local development (`http://localhost:3000`).
- **Appearance Theme** — System (Auto), Propcinity Light (Warm Limestone), or Propcinity Dark (Obsidian). Also toggleable directly from the popup or floating card header.
- **Automatically open the summarized dossier** — when off, a compact Propcinity pill appears and expands on click.
