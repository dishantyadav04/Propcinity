# Propcinity

Real estate decision intelligence platform. We don't show more properties — we help you choose the right one.

## Stack

- **Framework:** Next.js 16 (App Router, Turbopack)
- **Database:** Supabase (Postgres + RLS + pgvector)
- **Auth:** Supabase Auth (users) + custom HMAC+TOTP (admin)
- **AI:** OpenAI (embeddings + chat)
- **Storage:** Cloudflare R2
- **Email:** Resend
- **Analytics:** PostHog
- **Error tracking:** Sentry
- **Rate limiting:** Upstash Redis
- **Deployment:** Vercel

## Getting started

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

Copy `.env.example` to `.env.local` and fill in all values.

```bash
cp .env.example .env.local
```

### 3. Run the dev server

```bash
npm run dev
```

### 4. Type check and tests

```bash
npm run typecheck
npm test              # unit tests (Vitest)
npx eslint . --quiet  # lint (errors only)
```

Browser smoke tests use Playwright:

```bash
npx playwright install chromium   # first run only
npm run test:e2e
```

## Key conventions

- Middleware lives in `proxy.ts` (not `middleware.ts`) — Next.js 16 Turbopack convention.
- Admin auth is custom (password + TOTP), separate from Supabase Auth.
- All schema changes go in `supabase/migrations/` — never edit `docs/schema-reference.sql` directly.
- Mock data is opt-in via `NEXT_PUBLIC_USE_MOCK_DATA=true` in `.env.local`.

## Project structure

```
app/           → Next.js App Router pages and API routes
components/    → UI components (organized by domain)
lib/           → Utility functions, clients, auth helpers
services/      → Data access layer (Supabase queries)
hooks/         → React hooks
types/         → TypeScript type definitions
supabase/      → Database migrations
docs/          → Reference docs (schema, etc.)
```

## Admin access

Admin access is protected by: shared password + mandatory TOTP in production, signed session cookie
(HttpOnly, SameSite=Strict) with server-side session storage in Redis, and IP-based login rate limiting.