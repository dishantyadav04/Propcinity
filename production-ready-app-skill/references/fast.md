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
