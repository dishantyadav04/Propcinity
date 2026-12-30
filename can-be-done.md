# Production-Ready Roadmap — What Can Be Done

Complete audit of remaining production-readiness improvements for **Propcinity** based on `production-ready-app-skill` across all five pillars: **Fast**, **UI/UX**, **Secure**, **Scalable**, and **Reliable**.

---

## Pillar 1 — Fast (Performance & Latency)

### High / Medium Priority (Launch & Growth)
- [ ] **Catalog pagination & slim listing projection (pending T18)**: Add cursor/page pagination, a slim card-only DB projection, and versioned cache keys to `getPublishedProjects` and `/api/projects` so catalog reads stay fast past 100+ projects.
- [ ] **Database index & `EXPLAIN ANALYZE` audit**: Run `EXPLAIN ANALYZE` on hot Supabase queries (`projects_public`, `leads` CRM filters, `rera_dossiers`, `loan_applications`) and add missing composite indexes matching `WHERE`, `JOIN`, and `ORDER BY` predicates.
- [ ] **Core Web Vitals CI budgets**: Add Lighthouse CI (`@lhci/cli`) to `.github/workflows/ci.yml` enforcing LCP < 2.5s, INP < 200ms, and CLS < 0.1 so regressions fail the build.
- [ ] **LCP hero priority & lazy-loading audit**: Verify hero/LCP images on `/`, `/explore`, and `/projects/[slug]` use `priority` / `fetchPriority="high"` while below-the-fold gallery and card images use `loading="lazy"`.
- [ ] **Virtual scrolling for large admin lists**: Add virtual scrolling (e.g. `@tanstack/react-virtual`) to `components/admin/ui/DataTable.tsx` when leads/projects exceed a few hundred rows.
- [ ] **Search debouncing & `AbortController` cancellation**: Standardize explore and admin search/filter fetches with 250–350ms debouncing, `AbortController` cancellation for superseded requests, and in-flight deduplication.
- [ ] **Bundle size & dynamic import audit**: Run `@next/bundle-analyzer` to verify heavy libraries (`maplibre-gl`, `@tiptap/*`, `framer-motion`) are code-split strictly to routes that need them and remove unused JS/CSS.
- [ ] **Edge CDN, Brotli & HTTP/3 verification**: Confirm Cloudflare/Vercel edge serves `propcinity.in` and `images.propcinity.in` with Brotli compression and HTTP/3 (QUIC) enabled.
- [ ] **Idle-time scheduling**: Move small non-urgent client tasks (analytics enrichment, prefetch warmups) to `requestIdleCallback` with fallback.

---

## Pillar 2 — UI/UX Polish & Accessibility

### High / Medium Priority (Launch & Growth)
- [ ] **Buyer-facing `Cmd+K` / `Ctrl+K` command palette**: Extend keyboard-first quick navigation beyond admin so buyers can jump to projects, localities, loan calculator, or comparison views.
- [ ] **Modal/drawer focus trapping & focus restoration**: Audit custom dialogs (`Modal.tsx`, `Drawer.tsx`, consultation sheets) to ensure focus traps inside open dialogs and returns to the triggering element on close/`Escape`.
- [ ] **Undo toast for reversible destructive actions**: Replace immediate hard deletes with soft-delete/archive + a 5–10s Undo toast on admin leads, blogs, and projects.
- [ ] **Draft autosave & restore**: Persist in-progress form state (`ProjectForm`, `BlogForm`, loan application wizard) to `localStorage` with a "Restore unsaved draft" banner on reload, and wire `hooks/useUnsavedChanges.ts` into all long forms.
- [ ] **Explain disabled buttons & icon tooltips**: Add tooltips or inline helper text explaining why submit buttons are disabled, and add descriptive tooltips (with shortcuts where applicable) to all icon-only buttons.
- [ ] **400% zoom & WCAG AA contrast audit**: Verify key buyer pages (`/`, `/explore`, `/projects/[slug]`, `/loans`, `/compare`) at 400% zoom for zero horizontal overflow/clipping, and verify light + dark mode contrast ratios (>= 4.5:1 normal text, >= 3:1 UI/large text).
- [ ] **Saved table views & buyer breadcrumbs**: Let admin/agent users persist custom filter/sort/column presets in CRM tables, and add breadcrumbs to `/projects/[slug]` and `/blogs/[slug]`.
- [ ] **Optimistic UI with rollback audit**: Extend optimistic updates (with clean rollback + error toast) to shortlist toggles, note additions, and lead status changes.
- [ ] **Offline write queue & sync banner**: Queue offline saves/shortlists in IndexedDB and sync automatically with a status banner on reconnect.
- [ ] **Notification inbox & preferences UI**: Surface an in-app notification inbox and channel preferences UI backed by the existing `notification_preferences` table.
- [ ] **Locale formatting & i18n readiness**: Standardize all currency, number, and date formatting on `Intl.NumberFormat('en-IN')` / `Intl.DateTimeFormat('en-IN')`, and prepare externalized strings if Hindi/Marathi support is added later.
- [ ] **Container queries & scroll restoration**: Use CSS container queries on reusable project cards across grid/sidebar/compare contexts and verify scroll-position restoration when returning from `/projects/[slug]` to `/explore`.

### Late-Stage / Power-User
- [ ] **Record version history**: Store revision snapshots for projects/blogs so editors can diff and restore earlier versions.
- [ ] **Customizable dashboards**: Allow admins/agents to reorder or toggle dashboard widgets.
- [ ] **Live editing presence**: Show real-time presence indicators when two advisors view or edit the same lead or project.

---

## Pillar 3 — Secure (AppSec, Auth & Supply Chain)

### High / Medium Priority (Launch & Growth)
- [ ] **Bot detection (Cloudflare Turnstile)**: Add Turnstile verification to public submission endpoints (`/api/leads/qualify`, `/api/leads/callback`, `/api/contact`, `/api/loans/otp/send`, `/api/loans/applications`).
- [ ] **Nonce-based CSP**: Replace `'unsafe-inline'` in `script-src` (`next.config.ts`) with per-request cryptographic nonces generated in `proxy.ts`.
- [ ] **Secrets scanning, SAST & SBOM in CI**: Add Gitleaks/TruffleHog secret scanning (pre-commit + CI), CodeQL or Semgrep SAST, and CycloneDX SBOM + CVE gating on release builds.
- [ ] **Zero-trust access gateway for Admin & Agent portals**: Place Cloudflare Access (Zero Trust) or VPN/IP allowlisting in front of `admin.propcinity.in` and `agent.propcinity.in`.
- [ ] **Edge WAF & DDoS rules**: Enable Cloudflare WAF managed rulesets and edge rate-limiting rules on `propcinity.in`.
- [ ] **Active sessions UI & remote revocation**: Let signed-in buyers and agents view active devices/sessions and revoke individual sessions remotely.
- [ ] **DAST scanning on staging**: Run automated OWASP ZAP / Nuclei scans against staging to detect misconfigurations and auth edge cases.
- [ ] **Field-level PII encryption & secret rotation**: Envelope-encrypt sensitive buyer PII (phone/email/income) with dual-key zero-downtime rotation, and schedule periodic rotation for `ADMIN_SESSION_SECRET`, `AGENT_SESSION_SECRET`, and `AGENT_TOTP_ENCRYPTION_KEY`.
- [ ] **Upload archive & malware scanning**: If PDF/ZIP brochure or document uploads are added, enforce uncompressed archive size limits (zip-bomb defense) and async malware scanning before serving from an isolated origin.
- [ ] **Strict CORS allowlist**: Configure explicit trusted origins (never `*` with credentials) for any cross-origin API consumers such as the Chrome extension.
- [ ] **Passkeys (WebAuthn/FIDO2) & Argon2id**: Add optional phishing-resistant passkeys for admin/agent login; consider migrating password hashing from `scrypt` to `Argon2id` if native crypto bindings are introduced.
- [ ] **Webhook signature & replay verification**: If third-party webhooks (Stripe, Razorpay, WhatsApp, CRM) are integrated, enforce `timingSafeEqual` HMAC verification + timestamp window + event-ID deduplication.

### Late-Stage / Enterprise
- [ ] **mTLS between internal services**: Only relevant if split into internal microservices/clusters.
- [ ] **Strict server egress allowlists**: Restrict outbound traffic from containers/servers to approved API hosts only.
- [ ] **Signed container images (Sigstore/Cosign)**: Applicable if moving off Vercel to self-hosted containers.

---

## Pillar 4 — Scalable (Growth & Distributed Architecture)

### Growth Stage
- [ ] **Durable background job queue (QStash / Inngest / Trigger.dev)**: Move emails, MahaRERA dossier scrapes, bulk CSV imports, and R2 orphan cleanup off `after()` into a durable queue with concurrency limits, retries, priority lanes, and a dead-letter queue (DLQ).
- [ ] **Optimistic locking (`version` column)**: Add an integer `version` column to `leads`, `projects`, and `loan_applications` (`UPDATE ... WHERE id = $1 AND version = $2`) so concurrent advisor edits never silently overwrite each other.
- [ ] **Backpressure & load shedding**: Cap concurrent expensive operations (`/api/ai/ask`, live MahaRERA `/api/lookup`) with a Redis concurrency semaphore returning `503` + `Retry-After` under overload.
- [ ] **Supabase connection pooling verification**: Confirm production serverless queries use Supavisor transaction pooling (`:6543`) so traffic spikes cannot exhaust Postgres connections.
- [ ] **API versioning**: Introduce `/api/v1/*` if external clients (mobile app, Chrome extension, partner embeds) rely on long-lived API contracts.

### Enterprise / High Scale (Skip Until Scale Justifies Complexity)
- [ ] **Database read replicas & read-your-writes routing** (once primary read CPU becomes a bottleneck).
- [ ] **Time-based table partitioning** on high-growth append tables (`project_daily_stats`, `admin_audit_log`) once tables exceed millions of rows.
- [ ] **Database sharding**, **CQRS**, **Transactional Outbox**, **CDC**, **Saga pattern**, **Distributed locks with fencing tokens**, **API Gateway / BFF split**, and **WebSocket Pub/Sub backplane**.

---

## Pillar 5 — Reliable (Observability, Deployments & Disaster Recovery)

### High / Medium Priority (Launch & Growth)
- [ ] **Migrate `console.*` to structured redacted `logger`**: Replace remaining raw `console.log`/`console.error` calls in API routes with `lib/logger.ts`, binding `x-request-id`, `route`, `status`, and `durationMs`.
- [ ] **Supabase PITR & automated backup restore drills**: Enable Point-in-Time Recovery (PITR) on Supabase, document explicit RTO/RPO targets, and run periodic restore drills into a scratch project.
- [ ] **Dedicated staging environment & T20 migration baseline**: Provision a staging deployment (Vercel Preview + separate Supabase & Upstash instances) with sanitized seed data and complete the pending Supabase CLI baseline dump + `migration repair`.
- [ ] **Synthetic monitoring & uptime alerts**: Configure scheduled synthetic checks (Checkly / Better Stack / UptimeRobot) against `/api/health/ready`, `/explore`, and `/projects/[slug]` routed to on-call alerts with runbooks.
- [ ] **OpenTelemetry tracing & SLO/latency alerts**: Enable OTel tracing across API routes/DB queries, track p95/p99 latency + 5xx error rates, and define explicit SLOs and error budgets.
- [ ] **API contract, DB integration & load tests**: Add contract tests for `/api/lookup?view=summary` (Chrome extension), real-DB integration tests on staging, and pre-launch k6/Artillery load tests simulating traffic spikes.
- [ ] **Automated post-deploy rollbacks & expand-contract migrations**: Wire Sentry error-rate alerts to Vercel instant rollback and enforce expand-contract discipline for zero-downtime schema changes.
- [ ] **Nightly data reconciliation & cold archiving**: Add a nightly check verifying lead/loan-application integrity and archive aged `admin_audit_log` / `project_daily_stats` records to cold R2 storage.
- [ ] **Materialized views for heavy analytics**: Replace expensive real-time aggregations in admin dashboard stats with scheduled materialized views once row counts grow.

### Enterprise / High Scale (Skip Until Scale Justifies Complexity)
- [ ] **Multi-region active-active deployment**, **chaos testing**, **Kafka/Redpanda event streaming**, **service discovery**, and **dedicated per-job-class worker pools**.
