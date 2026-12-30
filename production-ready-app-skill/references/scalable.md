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
