# Propcinity MahaRERA Sync (Private Admin Chrome Extension)

Sync full 9-tab MahaRERA dossiers directly from your **production** `/admin/rera` panel without needing localhost, Playwright, or a terminal.

## 1-Minute Install (One Time)

1. Open Chrome and navigate to `chrome://extensions`.
2. Turn **Developer mode** ON (top-right toggle).
3. Click **Load unpacked** and select this folder: `extensions/propcinity-rera-capture`.

## Weekly Usage (Works on Production & Localhost)

1. Open your Propcinity Admin panel at `/admin/rera` (the extension auto-links to your site's origin and shows a green **Extension Connected** badge).
2. Click **Capture in Browser** (top bar or next to any RERA ID row).
3. Chrome opens MahaRERA in a new tab with the RERA ID pre-filled — **solve the CAPTCHA yourself** and click **View Details**.
4. Click **Walk Tabs & Sync to Propcinity** in the floating bottom-right widget.
5. The extension collects both portal JSON responses and rendered tab tables, uploads them straight to `/api/admin/rera/ingest` into Supabase, and refreshes `/admin/rera` automatically.
