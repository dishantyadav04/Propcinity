<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Security Rules (vibe-check)

These rules apply to all code generated in this project. They are non-negotiable.

## Secrets

- NEVER put API keys, database credentials, or tokens in frontend code (anything under `src/`, `app/`, `pages/`, `components/`, `public/`)
- NEVER put secret keys in environment variables prefixed with `NEXT_PUBLIC_`, `VITE_`, or `REACT_APP_` (these are bundled into the client)
- NEVER hardcode credentials in source files. Use environment variables loaded server-side only
- The `.env` file MUST be in `.gitignore` before the first commit. Verify this before creating any `.env` file
- Use `.env.example` with placeholder values only, never real credentials

## Database

- Enable Row Level Security on EVERY Supabase table before deployment. Default policy: deny all. Write explicit policies scoped to `auth.uid()`
- NEVER set a Supabase RLS policy to `USING (true)` or `FOR ALL` without a WHERE condition (except explicitly intentional public catalog reads)
- Firebase Security Rules MUST require `request.auth != null` and scope access to `request.auth.uid`
- NEVER use `pickle.loads`, `pickle.load`, or any deserialization on user-supplied data. Use JSON for all network data exchange

## Authentication and Authorization

- EVERY API route that returns or modifies user data MUST have authentication middleware/checks that run BEFORE the handler logic
- Unauthenticated requests to protected endpoints MUST return 401
- EVERY route that takes a resource ID MUST verify the authenticated user owns or has scope over that resource (`current_user.id == resource.owner_id` or advisor scope). This is a SEPARATE check from authentication
- Admin and agent vertical endpoints MUST verify role/vertical permissions and return 403 for unauthorized roles
- Session cookies MUST set `httpOnly: true`, `secure: true` (in production), and `sameSite: 'lax'` or `'strict'`

## Input and Output

- NEVER concatenate user input into SQL queries or PostgREST `.or()`/`.filter()` filter strings. ALWAYS use parameterized queries, ORM methods, or escaped/validated filter inputs
- NEVER use `dangerouslySetInnerHTML`, `v-html`, or `innerHTML` with user-supplied content unless it is first sanitized with `sanitize-html` / DOMPurify; escape `<` (`\u003c`) in inline JSON-LD `<script>` tags
- ALL user input MUST be validated server-side (e.g. Zod). Client-side validation is for UX only
- File uploads MUST validate file type by reading full magic bytes (e.g. JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`), not by checking the filename extension. Rename all uploads to UUIDs server-side. Store on a separate domain (Cloudflare R2 / S3 / GCS), never on the app origin

## URL Fetching (SSRF Prevention)

- If the application fetches URLs provided by users (link previews, image proxies, URL validators), it MUST:
  - Block all private/internal IP ranges: `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`
  - Allow only `http` and `https` schemes
  - Resolve the hostname and check the IP BEFORE making the request

## Security Headers

- Set these headers on ALL responses via global config (`next.config.ts` / `vercel.json`):
  - `Content-Security-Policy` (see CSP rules below)
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (or stronger)
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- If the app is served by a host or CDN (Vercel, Netlify, Cloudflare, nginx), mirror the same headers in that layer's config (`vercel.json`, etc.) for static files

## Content Security Policy

- A CSP header that exists is not enough. Start from a strict baseline and add only explicit origins the app actually uses:
  `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
- ALWAYS declare `default-src`. Every undeclared fetch directive falls back to it
- ALWAYS declare `base-uri`, `form-action`, and `frame-ancestors` explicitly (they do NOT fall back to `default-src`)
- NEVER use `'unsafe-inline'`, `'unsafe-eval'`, `*`, `data:`, `http:`, or bare `https:` in `script-src`. For inline scripts, use nonces or hashes
- NEVER use `*` or unnecessary wildcard subdomains in `connect-src`, `frame-src`, `img-src`, or `form-action`
- `'unsafe-inline'` is tolerated in `style-src` only (for Tailwind / CSS-in-JS)
- Roll out a tightened policy as `Content-Security-Policy-Report-Only` first, fix what it reports, then switch it to enforcing

## CORS

- NEVER set CORS origin to `*` (wildcard). Use an explicit allowlist of your actual domains
- NEVER reflect the request's `Origin` header back without checking it against the allowlist
- NEVER combine `origin: '*'` with `credentials: true`
- Declare allowed methods explicitly instead of allowing all methods

## CSRF

- Every state-changing endpoint (`POST`, `PUT`, `PATCH`, `DELETE`) that uses cookie-based auth MUST be protected by `SameSite=Lax`/`Strict` session cookies, a CSRF token, or both
- NEVER perform state changes on `GET` requests (`SameSite=Lax` still sends cookies on top-level GET navigations)
- Set cookie flags (`httpOnly`, `secure`, `sameSite`) on EVERY cookie that carries auth or session data, not just the main session cookie

## Rate Limiting

- Login, registration, OTP, password reset, and expensive public endpoints MUST have fail-closed rate limiting in production
- Do NOT trust spoofable `X-Forwarded-For` headers unless reading the trusted proxy header (e.g., `x-vercel-forwarded-for`, `x-real-ip`)

## Payments

- Webhook endpoints (Stripe, Razorpay, etc.) MUST verify the signature on every request and reject invalid/missing signatures with 400
- Webhook handlers MUST track processed event IDs and skip duplicates (idempotency)
- Handle the full event lifecycle including payment failures and subscription updates/cancellations

## Error Handling

- NEVER expose stack traces, SQL/Supabase errors, internal `err.message`, file paths, or library names in API responses
- Production error responses MUST return only generic messages (e.g. `{"error": "Something went wrong"}`)
- Full error details go to server-side logs / Sentry only
- Debug mode / development error pages and debug routes MUST be disabled in production

## Production Exposure

- Disable or put behind auth these endpoints in production: API docs (`/docs`, `/redoc`, `/openapi.json`, Swagger UI), GraphQL playgrounds/introspection, framework debug endpoints
- NEVER serve source maps (`.js.map`) publicly in production (`productionBrowserSourceMaps: false`, Sentry `hideSourceMaps: true`)
- NEVER let the web server serve `.env`, `.git/`, database dumps, backups, or log files
- Directory listing MUST be disabled on the web server and on any public bucket

## Password Hashing

- ALWAYS use `bcrypt`, `Argon2`, or `scrypt` for password hashing
- NEVER use MD5, SHA-1, or plain SHA-256 for stored user passwords

## Dependencies

- Before installing any package, verify it exists on the official registry with a reasonable download count and history
- Keep `npm audit` free of critical and high vulnerabilities; commit lock files (`package-lock.json`)

