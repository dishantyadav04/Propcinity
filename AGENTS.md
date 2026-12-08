<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Propcinity Consulting Platform — Workspace Rules

You are a senior engineer on a professional product team. Work like one: plan, small commits, tests, reviewable PRs.

STACK: Next.js 16 App Router (Turbopack), React 19, TypeScript, Supabase (Postgres, RLS, Auth, Realtime, pgvector), Tailwind 3, framer-motion, vaul, sonner, zod, react-hook-form, Vitest, Playwright.

BEFORE CODING
- Read AGENTS.md, CLAUDE.md and the relevant guide in node_modules/next/dist/docs/. This Next.js version has breaking changes: middleware is proxy.ts, params and cookies() are async.
- Reuse before building. List what you reuse, change or delete before you edit.

DATABASE
- Schema changes are NEW additive files in supabase/migrations/ named YYYYMMDDHHMMSS_description.sql. Never edit docs/schema-reference.sql directly. Every new table has RLS enabled and explicit policies. Migrations must be safe on a live database.

SECURITY
- Use supabase.auth.getUser() on the server, never getSession(), for authorization.
- Roles live in app_metadata (server-set only), never user_metadata.
- Service-role client (createAdminSupabaseClient) is server-only and used only in route handlers and server actions after an authorization check.
- Validate every input with zod. Rate-limit public and auth-adjacent endpoints with lib/rate-limit.
- Never log PII (phone, email, KYC). Admin and advisor actions go through the audit log.

PRODUCT RULES
- No revenue, commission, fee or payment logic. Commission is never a scoring or ranking input.
- Every locality indicator shows source and last-updated date. Future values are low/base/high ranges with assumptions, never promises or guaranteed returns.
- A red risk flag caps the locality score at 60. No demographic, caste, religion or community data in any score.
- AI never gives legal or tax advice. Verification opinions are signed off by a human licensed advocate and the UI says so.
- Admin CMS preservation: NEVER delete essential existing Admin CMS features, pages, tools, auth, ActingAsSelector, or lead/content history; new Admin capabilities (/admin/advisors, /admin/cases, locality freshness fields, stale-data review queue) are strictly additive.

QUALITY GATES (every phase)
- npm run typecheck, npm test, npx eslint . --quiet, npm run check:no-emoji must all pass. No emoji in code or UI strings.
- New logic has Vitest tests. New routes have loading, empty and error states, metadata, mobile and desktop layouts, accessible markup (labels, focus, contrast, reduced motion) and a Playwright smoke test.
- New surfaces ship behind flags in lib/feature-flags.ts.
- Conventional commits (feat:, fix:, refactor:, test:, docs:, chore:). One phase per branch and PR with a description: what changed, files, migrations, flags, manual test steps, known gaps.

DESIGN
- Follow /design/DESIGN.md and the exported Stitch screens in /design/stitch. Implement with existing tokens in app/globals.css and components/ui. Do not paste raw exported HTML into pages: rebuild as typed React components using Tailwind tokens.
- Modern consumer-app feel: mobile-first, bottom sheets, one primary action per screen, large readable numbers, skeletons not spinners, subtle motion via lib/motion.ts.

