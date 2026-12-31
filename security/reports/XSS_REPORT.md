# XSS Security Report

## Status: PASS (Fixed from MEDIUM)

## Findings & Fixes
- Zero occurrences of `eval(`, `new Function`, `document.write`, or `outerHTML`.
- **Fixed:**
  1. Enforced `http://` / `https://` protocol validation in `lib/project-schema.ts` (`brochure_url`, `reraLink`) and `lib/rera/capture-format.ts` (`officialUrl`), and added `safeHttpUrl()` in `lib/safe-redirect.ts`.
  2. Enforced `parsed.protocol === 'https:'` in `lib/sanitize.ts` iframe `exclusiveFilter`.
  3. Added read-time HTML sanitization in `services/blogs.ts` (`mapBlogRow`) for defense-in-depth.
  4. Escaped `<` (`\u003c`) in `app/layout.tsx` Organization JSON-LD script.
  5. Hardened Chrome extension `content.js` & `popup.js` against `javascript:` URLs and unescaped counts.
