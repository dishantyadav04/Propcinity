# SQL_INJECTION Security Report

## Status: PASS (Fixed from HIGH)

## Findings & Fixes
- No raw SQL string concatenation exists in app code or SQL migrations; all `.rpc()` calls pass typed parameters.
- **HIGH Fixed:** `app/api/admin/contact/route.ts` interpolated raw `search` directly into PostgREST `.or(\`name.ilike.%${search}%,email.ilike.%${search}%\`)`.
- **MEDIUM Fixed:** Incomplete `.or()` sanitization (missing `"`, `\`, `%`, `_`, `*`) in `lib/lead-filters.ts`, `app/api/admin/search/route.ts`, `app/api/agent/property/projects/route.ts`, `services/rera-dossiers.ts`, and `lib/admin-audit.ts`.
- Added shared [`lib/postgrest-sanitize.ts`](../../lib/postgrest-sanitize.ts) (`sanitizePostgrestSearch`) with unit tests in `tests/security-hardening.test.ts` and applied it across all affected search filters.
