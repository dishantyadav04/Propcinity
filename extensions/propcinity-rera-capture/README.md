# Propcinity Admin Sync (MahaRERA & Housiey Chrome Extension)

One private Chrome extension for Propcinity admins that works on **production** and **localhost**:

1. **MahaRERA Weekly Sync**: Solve the CAPTCHA yourself in Chrome, click **Walk Tabs & Sync to Propcinity**, and populate all 9 statutory tabs in Supabase (`/api/admin/rera/ingest`).
2. **Housiey.com Property & Unit Plan Importer**: Open any project page on `housiey.com`, click **Walk Plans & Import Draft to Propcinity**, and import the project name, builder, locality, specs, RERA IDs, amenities, unit configurations (BHK, carpet area, price), and R2-mirrored gallery + master plan + unit floor plan images directly as a Draft (`/api/admin/projects/import-housiey`).

## 1-Minute Install (One Time)

1. Open Chrome and navigate to `chrome://extensions`.
2. Turn **Developer mode** ON (top-right toggle).
3. Click **Load unpacked** and select this folder: `extensions/propcinity-rera-capture`.
4. After future updates, just click the **Reload** icon on the extension card in `chrome://extensions`.
