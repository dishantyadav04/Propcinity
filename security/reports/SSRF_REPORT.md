# SSRF Security Report

## Status: PASS (Fixed from LOW)

## Findings
- Audited every outbound server-side network call (`lib/overpass.ts`, `lib/landmarks.ts`, `lib/rera/maharera-lookup.ts`, `lib/rera/maharera-any.ts`, `app/api/admin/rera/fetch/route.ts`, `lib/posthog-delete.ts`, `app/opengraph-image.tsx`, `next.config.ts` `images.remotePatterns`).
- No user-supplied URL or hostname reaches server-side `fetch()`.
- **Fixed:**
  - Enforced `https:` protocol validation on optional `RERA_VENDOR_API_URL` before sending Bearer credentials (`app/api/admin/rera/fetch/route.ts`).
  - Added `encodeURIComponent(projectId)` in `lib/posthog-delete.ts`.
