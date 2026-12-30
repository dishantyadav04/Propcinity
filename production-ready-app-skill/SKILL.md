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
