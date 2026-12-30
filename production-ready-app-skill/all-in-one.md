---
name: production-ready-app
description: Audit, design, harden, and implement production-readiness practices for web and full-stack apps across five pillars: performance (fast), UI/UX polish and accessibility (premium UI), security, scalability, and reliability. Use when the user asks to make an app production-ready, review or audit a codebase/architecture, optimize speed, secure endpoints/auth/uploads, prepare for scale, improve UI polish/UX, or set up observability, deployments, and disaster recovery.
---

# Production-Ready App

A unified playbook covering 5 modular sub-domains for taking a web or full-stack app from prototype to production. Load only the reference file(s) relevant to the user's current task to stay focused and concise.

## Sub-Domain Reference Files

- `references/fast.md` - Caching (Redis, browser, ETags), queries, N+1, pagination, indexes, pooling, code splitting, assets, WebP, Brotli, HTTP/3, Core Web Vitals, virtual scrolling, idle work.
- `references/ui-ux.md` - Skeletons, optimistic UI, layout shift prevention, responsiveness, empty/error states, dark mode, toasts, form UX, undo, design tokens, contrast, keyboard nav, reduced motion, 400% zoom, command palette, onboarding, autosave, offline mode, version history, i18n, real-time presence.
- `references/secure.md` - Argon2id, RBAC, field-level permissions, PKCE, passkeys, 2FA, RLS, SQLi/CSRF/SSRF protection, CSP/CORS, rate limiting, cookies, webhook signatures, encryption, mTLS, WAF/DDoS, zip-bomb/malware upload checks, secrets/SAST/DAST/SBOM scans, audit logs.
- `references/scalable.md` - Horizontal scaling, statelessness, load balancing, autoscaling, job queues, worker pools, circuit breakers, idempotency, retries/backoff, read replicas, partitioning, sharding, object storage, CQRS, saga, transactional outbox, CDC, distributed locks, API gateway, BFF, versioning, optimistic locking.
- `references/reliable.md` - Backups, PITR, structured logging, OpenTelemetry tracing, timeouts/deadlines, health checks, error tracking, feature flags, staging, rollbacks, blue-green deploys, expand-contract migrations, DLQ, cache stampede prevention, SLOs/error budgets, chaos/load/contract tests, multi-region, DR drills, nightly reconciliation.

## When to Use

- The user asks to make their app "production-ready" or run a launch readiness audit.
- The user wants to review code, architecture, or an API against best practices for speed, security, scale, reliability, or UI/UX.
- The user asks how to implement a specific item from any of the five pillars (for example, "add idempotency keys", "fix N+1 queries", "block SSRF", "set up expand-contract migrations").
- The user asks for a phased roadmap to harden an MVP without over-engineering early.

## Workflow

1. **Identify scope and stage.** Ask briefly only if the stack or target scale is completely unclear. Classify the request into one or more pillars and read the matching `references/*.md` file(s).
2. **Prioritize by impact.** Never recommend all items at once for a small app. Separate **Launch Essentials** (high risk if skipped: auth, server validation, secrets, HTTPS, backups, timeouts, error tracking, basic indexes, pagination) from **Growth Stage** (queues, caching, CDN, read replicas, CI scans, staging, health checks) and **Enterprise / High Scale** (multi-region, sharding, CQRS, saga, CDC, mTLS, chaos testing, passkeys).
3. **Audit and implement concretely.** For each applicable item, explain the exact risk it prevents and provide actionable, stack-appropriate code, configs, headers, or SQL.
4. **Verify.** Provide a concrete check (command, header inspection, `EXPLAIN ANALYZE`, load test threshold, or automated test) so the user can confirm the fix actually works.

## Gotchas

- Do not dump all 5 reference files into a single answer unless the user asks for a full master checklist.
- Apply **defense in depth** on security: client checks improve UX, while server checks enforce rules.
- Treat distributed-systems items (sharding, CQRS, saga, mTLS, multi-region) as late-stage tools; warn against premature complexity when a well-indexed monolith with caching and queues solves the problem.

---

# Fast (Performance and Latency)

Use this reference when auditing or optimizing frontend load speed, backend response times, database queries, network payloads, or rendering performance.

## Caching and Network Delivery

- **Add Redis caching** for hot, read-heavy data with explicit TTLs and clear invalidation keys.
- **Add browser caching** using `Cache-Control` headers (`public, max-age=31536000, immutable` for hashed assets; `no-cache` or short `max-age` for dynamic content).
- **Add ETags to APIs** so clients can send `If-None-Match` and receive `304 Not Modified` instead of full payloads.
- **Put the app on a CDN** to serve static assets and edge-cached responses closer to users.
- **Enable Brotli compression** (with gzip fallback) for HTML, CSS, JS, JSON, and SVG.
- **Turn on HTTP/3** (QUIC) on your edge/CDN/reverse proxy to cut connection setup latency and eliminate head-of-line blocking on lossy networks.

## Database and API Efficiency

- **Paginate API results** using cursor-based pagination for large/changing feeds (or bounded offset pagination with max `limit`).
- **Fix N+1 queries** using eager loading, joins, or batched DataLoader queries.
- **Add database indexes** matching actual `WHERE`, `JOIN`, and `ORDER BY` predicates (including composite indexes in selectivity order).
- **Add connection pooling** (e.g., PgBouncer or ORM pool limits) so bursts do not exhaust database connections.
- **Batch database writes** (bulk inserts/upserts) instead of row-by-row round trips.
- **Run `EXPLAIN ANALYZE` on slow queries** to confirm index scans and spot sequential scans, bad estimates, or memory spills.
- **Run independent API calls in parallel** (`Promise.all` / `Promise.allSettled`) instead of awaiting sequentially.
- **Prevent duplicate API requests** via request deduplication (e.g., TanStack Query / SWR / in-flight map).
- **Cancel outdated requests** using `AbortController` when filters, search terms, or routes change.

## Frontend Rendering and Assets

- **Debounce the search box** (typically 200-400ms) so typing does not fire an API call per keystroke.
- **Lazy-load images** below the fold with `loading="lazy"`.
- **Load the main hero/LCP photo first** with `fetchpriority="high"` and avoid lazy-loading it.
- **Convert photos to WebP** (or AVIF with fallback) and serve responsive `srcset` sizes.
- **Split code by page/route** (dynamic imports) so users download only what the current screen needs.
- **Remove unused JS and CSS** via tree-shaking, bundle analysis, and purging dead styles.
- **Add virtual scrolling to long lists** so only visible DOM nodes are rendered.
- **Use `content-visibility: auto`** (with `contain-intrinsic-size`) on heavy off-screen sections to skip rendering work until scrolled into view.
- **Run small non-urgent jobs in idle time** (`requestIdleCallback` or yielding chunks) to keep the main thread responsive.
- **Set Core Web Vitals budgets** (LCP, INP, CLS) in CI so regressions fail the build before release.

---

# UI/UX Polish and Premium UI

Use this reference when auditing or building frontend experience, visual polish, accessibility, forms, dashboards, or advanced user workflows.

## Loading, Feedback, and State Clarity

- **Add skeleton loaders** matching final layout shapes instead of blank screens or generic spinners.
- **Add optimistic UI** for fast, predictable actions (likes, toggles, reorders) with clean rollback on failure.
- **Prevent layout shifts (CLS)** by reserving explicit `width`/`height` or `aspect-ratio` on images, embeds, and dynamic slots.
- **Create proper empty states** explaining why nothing is shown and offering a clear primary action.
- **Add error states with retry** that preserve user context and allow one-click recovery.
- **Add feedback on button clicks** (loading spinner, disabled in-flight state, pressed styling) to prevent double submits.
- **Add toast messages** for brief, non-blocking confirmations (and reserve inline errors for actionable failures).
- **Show clear form errors** inline next to the offending field, keeping valid inputs intact.
- **Say why a button is disabled** via helper text or tooltip so users know what condition is missing.
- **Add an undo button** for reversible destructive actions (delete, archive, move) before permanent commit.
- **Warn about unsaved changes** on route transitions and `beforeunload`.
- **Autosave and restore drafts** locally or server-side so refreshes or drops never lose long work.

## Responsive Layout, Tokens, and Accessibility

- **Make layouts responsive** across mobile, tablet, and desktop breakpoints.
- **Use container queries** so reusable components adapt to their parent container rather than just the viewport.
- **Use shared design tokens** (CSS variables for color, spacing, radius, type scale, z-index) for consistency.
- **Add a dark mode** driven by semantic tokens and respecting `prefers-color-scheme`.
- **Improve color contrast** to meet WCAG AA (at least 4.5:1 for normal text, 3:1 for large text/UI icons).
- **Add keyboard navigation** with visible focus rings, logical tab order, and Escape-to-close support.
- **Restore focus after a dialog** closes back to the trigger element that opened it.
- **Respect reduced motion** via `@media (prefers-reduced-motion: reduce)`.
- **Test pages at 400% zoom** to confirm no horizontal overflow, clipping, or overlapping controls.
- **Keep scroll position** when navigating back or returning from detail views.
- **Add smooth page transitions** that feel fast and never block input.

## Power-User and Premium Workflows

- **Add a `Ctrl+K` / `Cmd+K` command palette** for keyboard-first navigation and quick actions.
- **Add an onboarding tour** that guides first-time users to their first meaningful outcome without nagging.
- **Hide advanced options** behind progressive disclosure so default screens stay simple.
- **Break long forms into steps** (multi-step wizard) with progress indicators and per-step validation.
- **Add filters to search** (faceted filtering, sorting, and clear-all chips).
- **Add saved views to tables** so users can persist filter/sort/column combinations.
- **Add deep links to every screen** (URL reflects route, tab, filters, pagination, and selected item).
- **Add breadcrumbs to pages** for deep hierarchies so users never lose context.
- **Add tooltips to icon-only buttons** describing the action (and shortcut if any).
- **Add bulk actions** (multi-select checkboxes + floating action bar) for repetitive admin/list tasks.
- **Show dates, times, numbers, and money by country/locale** using `Intl` APIs.
- **Support multiple languages (i18n)** with externalized strings, plural rules, and RTL readiness where needed.
- **Add an offline mode** (service worker caching + queued writes/sync banner) when field or flaky-network usage matters.
- **Add a version history** allowing users to inspect and restore earlier revisions of important records.
- **Add a notification inbox** alongside real-time alerts so users can review missed updates.
- **Add notification preferences** per channel (in-app, email, push) and event type.
- **Let users arrange the dashboard** (reorder/hide/resize widgets) when serving diverse personas.
- **Show who is editing right now** (live presence indicators) on collaborative records.

---

# Secure (AppSec, Auth, and Infrastructure Hardening)

Use this reference when auditing or implementing authentication, authorization, input handling, uploads, encryption, network security, or CI/CD security scanning.

## Authentication and Session Security

- **Hash passwords with Argon2id** (tuned memory/time/parallelism parameters) instead of fast hashes or legacy defaults.
- **Add two-factor authentication (2FA/MFA)** using TOTP or WebAuthn.
- **Add passkeys** (WebAuthn/FIDO2) for phishing-resistant passwordless login.
- **Add PKCE to OAuth/OIDC login** flows to prevent authorization code interception.
- **Configure secure cookies** with `HttpOnly`, `Secure`, and appropriate `SameSite` (`Lax` or `Strict`).
- **Rotate refresh tokens** on every use and revoke the token family if reuse is detected.
- **Make password-reset links single-use**, cryptographically random, and short-lived.
- **Give every login error one generic message** (avoid revealing whether an email/account exists).
- **Show all logged-in devices/sessions** and let users revoke individual sessions remotely.

## Authorization and Data Isolation

- **Implement RBAC** (role-based access control) enforced on the server for every route and action.
- **Check permission on every field** (prevent mass assignment / over-posting, e.g., stopping a user from sending `role: "admin"` in an update payload).
- **Turn on row-level security (RLS)** in the database for multi-tenant isolation as defense in depth.
- **Give services minimum access (least privilege)** with scoped IAM roles and DB users.
- **Put an access gateway / VPN / zero-trust proxy in front of admin panels** instead of exposing them directly to the public internet.
- **Keep a tamper-proof (append-only) audit log** for sensitive reads, role changes, exports, and admin actions.

## Input, Request, and Upload Safety

- **Prevent SQL injection** with parameterized queries / prepared statements everywhere.
- **Validate all inputs on the server** using strict schemas (types, lengths, enums, ranges), even if validated on the client.
- **Add CSRF protection** (anti-CSRF tokens and/or `SameSite` cookies + origin checks) on state-changing requests.
- **Set up CSP (Content Security Policy) headers** to restrict script, frame, and connect sources against XSS.
- **Allow only your own trusted origins in CORS** (never wildcard `*` with credentials).
- **Block SSRF in server-side URL fetches** by allow-listing schemes/hosts and rejecting private/link-local IP ranges and cloud metadata endpoints (`169.254.169.254`).
- **Check upload file type (magic bytes, not just extension) and max size**.
- **Limit unzipped archive size** (protect against zip bombs where a tiny archive expands to petabytes).
- **Scan uploads for malware** asynchronously before making them downloadable or serving from a separate origin.
- **Use signed URLs that expire** for private downloads and direct uploads.

## Webhooks, APIs, Secrets, and Cryptography

- **Keep API keys and secrets on the server** (never ship private keys in client bundles or commit them to Git).
- **Verify webhook signatures** using constant-time comparison (`timingSafeEqual`).
- **Check webhook timestamp and event ID** to block replay attacks and duplicate processing.
- **Add rate limiting** per IP, per user, and stricter limits on auth/expensive endpoints.
- **Add bot detection** (turnstile/captcha/behavioral checks) on signups, logins, and public forms.
- **Force HTTPS everywhere** with TLS 1.2+ and HSTS headers.
- **Encrypt sensitive data fields** at rest (envelope encryption / KMS) in addition to disk encryption.
- **Rotate encryption keys and secrets** regularly with zero-downtime dual-key support.
- **Hide passwords, tokens, and PII in logs** (structured redaction before log emission).
- **Use mTLS between internal services** in sensitive or multi-cluster environments.

## Network, Edge, and Supply Chain

- **Add a WAF (Web Application Firewall)** to block common exploit patterns (SQLi/XSS/scanners).
- **Add DDoS protection** at the edge/CDN layer.
- **Restrict outgoing (egress) traffic** from servers/containers to only required destinations.
- **Scan code for secrets** in pre-commit hooks and CI.
- **Add SAST scans to CI/CD** to catch vulnerable code patterns automatically.
- **Run DAST scans on staging** to probe the running app for misconfigurations and auth flaws.
- **Keep dependencies updated** automatically (Dependabot/Renovate) with lockfiles.
- **Generate an SBOM and scan packages** for known CVEs before release.
- **Sign container images** (e.g., Sigstore/Cosign) and verify signatures at deploy time.

---

# Scalable (Growth and Distributed Architecture)

Use this reference when designing or refactoring systems for higher traffic, large datasets, asynchronous workloads, or microservice coordination. Always note whether the user's current scale genuinely justifies distributed patterns before recommending them.

## Compute and Traffic Scaling

- **Keep servers stateless** (no in-memory session or local file state) so any instance can handle any request.
- **Add load balancing** across multiple app instances with active health probes.
- **Implement horizontal scaling** behind the load balancer.
- **Add autoscaling** driven by CPU, memory, request latency, or custom metrics.
- **Put an API gateway in front** for centralized auth, routing, rate limiting, and TLS termination.
- **Add a BFF (Backend for Frontend)** when web and mobile clients need significantly different payload shapes.
- **Add API versioning** (URI or header) so breaking changes do not break older clients or mobile apps.
- **Broadcast WebSocket messages** via a pub/sub backplane (e.g., Redis Pub/Sub or NATS) so connected clients on different servers receive events.

## Async Workloads and Resilience Under Load

- **Move heavy work to a job queue** (emails, exports, video/image processing, webhooks) so HTTP requests stay fast.
- **Add workers automatically when the queue grows** (queue-depth autoscaling).
- **Limit jobs running at once** (concurrency caps) to avoid overwhelming downstream DBs or APIs.
- **Add backpressure** (bounded queues, load shedding, `429`/`503` responses) so overload degrades cleanly instead of crashing.
- **Implement circuit breakers** to stop hammering failing dependencies and fail fast until they recover.
- **Retry with exponential backoff and jitter** only on transient, idempotent failures.
- **Use idempotency keys** on mutating endpoints (especially payments and webhooks) so retries never duplicate effects.
- **Merge identical in-flight requests (request coalescing / singleflight)** to prevent redundant upstream work.

## Data Architecture and Consistency

- **Store uploaded/user files in object storage** (S3/R2/GCS) instead of local server disks.
- **Add database read replicas** to offload heavy read/analytics traffic from the primary.
- **Add read-your-writes consistency** (route a user's reads to primary briefly after their own write) when replication lag confuses users.
- **Partition big tables** (by time or tenant) to keep indexes smaller and pruning/archiving fast.
- **Shard the database** across multiple nodes only after indexing, caching, replicas, and partitioning are exhausted.
- **Add a version column (optimistic locking)** to detect and reject concurrent stale writes (`UPDATE ... WHERE id = ? AND version = ?`).
- **Add distributed locks** (with leases/fencing tokens) sparingly for mutual exclusion across instances.
- **Split reads and writes (CQRS)** when read models and write models diverge sharply in shape or scale.
- **Add a transactional outbox** so database updates and event publishing succeed atomically.
- **Set up CDC (Change Data Capture)** to stream database changes reliably to search indexes, caches, or warehouses.
- **Use the saga pattern** (with compensating actions) for multi-service workflows where distributed 2PC transactions are impractical.

---

# Reliable (Observability, Deployments, and Disaster Recovery)

Use this reference when setting up monitoring, backups, incident readiness, safe deployments, database migrations, or resilience testing.

## Observability and Alerting

- **Implement structured logging** (JSON with request/trace IDs, user/tenant IDs, status, latency, and error codes).
- **Add OpenTelemetry tracing** across APIs, databases, and queues to spot where time is spent.
- **Add error tracking** (e.g., Sentry/Bugsnag) with source maps, release tags, and grouping.
- **Monitor p95 and p99 API latency** alongside error rates and throughput (not just averages).
- **Monitor queue age and lag** so stuck or under-provisioned workers trigger alerts before users complain.
- **Add synthetic monitoring** (scheduled probes executing critical user journeys like login and checkout).
- **Add uptime alerts** routed to the right on-call channel with actionable runbooks.

## Runtime Resilience and Isolation

- **Set API timeouts** on every outbound HTTP, DB, and RPC call.
- **Add request deadlines** propagated end-to-end so downstream work cancels once the caller gives up.
- **Add graceful shutdown** (stop accepting new requests, finish in-flight work, close DB/queue pools on `SIGTERM`).
- **Add React error boundaries** (or framework equivalents) so a widget crash does not blank the whole page.
- **Add graceful degradation** (fallback cached data, read-only mode, disabled non-critical features) when dependencies fail.
- **Add a dead-letter queue (DLQ)** for jobs that exhaust retries, with alerts and replay tooling.
- **Give background jobs priorities** (separate critical vs. bulk lanes) and **give each job class its own worker pool** so slow reports cannot starve password resets.
- **Set per-customer/tenant rate and quota limits** (noisy-neighbor protection).
- **Prevent cache stampedes** using locking, jittered TTLs, or stale-while-revalidate.
- **Add event streaming** (e.g., Kafka/Redpanda) when durable, replayable multi-consumer event logs are required.
- **Use materialized views** (refreshed on schedule or incrementally) for expensive reporting queries.
- **Add service discovery** in dynamic container/cluster environments so instances find healthy peers automatically.

## Safe Deployments, Migrations, and Testing

- **Set up a staging site** mirroring production config (with sanitized test data).
- **Add health checks** (separate liveness and readiness probes).
- **Add feature flags** to decouple deploys from releases and kill broken features instantly.
- **Use blue-green deployment** (or canary releases) for zero-downtime swaps.
- **Implement automated rollbacks** when error rates or latency breach thresholds post-deploy.
- **Version database migrations** in source control and run them reproducibly in CI/CD.
- **Use expand-contract migrations** (add column, dual-write, backfill, switch reads, drop old column) for zero-downtime schema changes.
- **Add integration tests** covering real DB queries, auth rules, and core API flows.
- **Add API contract tests** to prevent breaking consumers across services.
- **Load test the app** against realistic traffic spikes before launch.
- **Run chaos tests** (inject latency, drop pods/dependencies) at mature scale to verify recovery paths.

## Backups, Recovery, and Data Integrity

- **Add automated backups** stored in a separate account/region with periodic restore checks.
- **Turn on point-in-time recovery (PITR)** to roll the database back to an exact second before accidental corruption/deletion.
- **Set explicit RTO (Recovery Time Objective) and RPO (Recovery Point Objective)** targets aligned with business needs.
- **Run disaster recovery (DR) drills** regularly so recovery steps are proven, not theoretical.
- **Run the app in multiple regions** when uptime targets require surviving a full regional outage.
- **Archive old data automatically** to cold storage to control DB size and cost.
- **Reconcile critical data every night** (payments, ledgers, inventory, balances) to catch silent drift early.
- **Set an SLO and an error budget** so reliability targets guide feature velocity vs. hardening work.
