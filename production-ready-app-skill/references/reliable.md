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
