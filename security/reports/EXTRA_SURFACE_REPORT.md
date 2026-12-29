# Extra Attack Surface Report (Open Redirects, Chrome Extension, Server Actions)

## Status: PASS (Fixed from HIGH)

## Open Redirects — Fixed (4 HIGH)
1. `lib/safe-redirect.ts`: `safeInternalPath()` previously allowed `/.//evil.com` and `/..//evil.com` (normalized to `//evil.com`). Fixed by rejecting backslashes/control chars and re-checking `!u.pathname.startsWith('//')`.
2. `proxy.ts`: Legacy `/admin/*` and `/agent/*` prefix stripping used `new URL(cleanPath, request.url)`, allowing `/admin//evil.com` → `308 https://evil.com/`. Fixed by cloning `request.nextUrl` and setting `.pathname = safeInternalPath(cleanPath, '/')`.
3. `app/admin/login/page.tsx` & `app/agent/login/page.tsx`: Replaced naive `startsWith('/') && !startsWith('//')` check (bypassed by `/\evil.com` and `/%09/evil.com`) with `safeInternalPath()`.

## Chrome Extension (`extensions/propcinity-rera-dossier/`) — Hardened (2 HIGH, 2 MEDIUM)
- Validated `officialMahaReraUrl` scheme (`https:`/`http:` only) in `content.js` & `popup.js`.
- Coerced all numeric counts (`complaintsSummary`, `litigationsSummary`, `professionalsSummary`, `changelogByCategory`) via `Number(...) || 0` before `innerHTML`.
- Switched widget to closed Shadow DOM (`attachShadow({ mode: "closed" })`), enforced `if (!event.isTrusted) return` in `handleClick`, and deferred `loadProject()` when `autoShow` is `false`.
- Validated cached `propcinityProject.path` and restricted `propelder:open` destinations to `apiBase` or official MahaRERA origins in `background.js`; enforced `https:` for non-localhost `apiBase` in `options.js`.
- **Recommended follow-up:** Narrow `manifest.json` `host_permissions` from `<all_urls>` to `https://www.propcinity.in/*` plus `optional_host_permissions`.

## Server Actions — PASS
- Only one `'use server'` action exists (`deleteUserAccount` in `app/profile/privacy/actions.ts`), properly authenticated via `supabase.auth.getUser()` with zero user-supplied resource IDs.
