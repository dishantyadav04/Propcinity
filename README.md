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

## Finance

Propcinity includes a buyer-side home-loan and affordability layer across project pages, `/compare`, and the `/loans` hub.

### Engine & Architecture
- **Pure calculation engine** (`lib/finance-engine.ts`, building on `lib/cost-of-ownership.ts` and `lib/finance-calculations.ts`): computes funding plans (`planFunding`), bank offer rankings (`buildOffers` / `quoteProducts`), under-construction carry and delay stress (`constructionCarry`), prepayment/rate-shock scenarios (`simulatePrepayment` / `rateShock`), affordability ceilings (`maxAffordablePrice`), and RERA/legal loan risk flags (`deriveRiskFlags`). UI components never duplicate finance maths.
- **Local-first profile store** (`lib/finance-profile.ts` + `hooks/useFinanceProfile.ts`): stores buyer income, co-applicant income, existing EMIs, savings, age, employment, credit band, rent, rate, and tenure in `localStorage` (`STORAGE_KEYS.FINANCE`) via `lib/storage.ts`. It stays on the device by default and syncs across Pricing, Finance, Compare, and `/loans`.
- **Consent-based lead summary** (`lib/finance-snapshot.ts` + `lib/finance-snapshot-schema.ts`): only when a buyer explicitly ticks the opt-in consent box on a consultation or callback form does a coarse summary (loan & cash rounded to ₹1 lakh, EMI ratio band, credit band, employment, assumed rate/tenure — never exact income, savings, or EMIs) attach to the lead for in-house advisors only.

### Data Model & Updating Bank Rates
- **Tables**: `banks` and `loan_products` (`supabase/migrations/20261213120000_loan_products.sql`), plus `leads.finance_snapshot` and `leads.finance_consent_at` (`supabase/migrations/20261213120100_lead_finance_snapshot.sql`).
- **No rates are seeded in code or migrations.** Admins manage banks, aliases (matched automatically against project `bank_approvals`), credit-band rates, processing fees, caps, source URLs, and mandatory `rate_as_of` dates in `/admin/banks`.
- **Staleness & caching**: public reads go through `GET /api/loan-products` (Redis-cached under `loans:products` with `s-maxage=300, stale-while-revalidate=3600`). Any write in `/admin/banks` invalidates `loanCacheKeys()`. Rates older than 45 days are flagged as stale in admin and buyer UIs.
- **Defaults to verify before launch**: tax, GST, and FOIR/age/tenure assumptions live in `COST_DEFAULTS` (`lib/cost-of-ownership.ts`) and `FINANCE_DEFAULTS` (`lib/finance-engine.ts`) and are marked `VERIFY`.