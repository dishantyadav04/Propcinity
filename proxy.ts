// proxy.ts  ← Next.js 16 convention (replaces middleware.ts)
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticatedEdge } from '@/lib/admin-auth-edge'
import { isAdminHost } from '@/lib/admin-host'
import { getAgentSessionEdge } from '@/lib/agent-auth-edge'
import { isAgentHost } from '@/lib/agent-host'
import { safeInternalPath } from '@/lib/safe-redirect'
import { isSameOriginRequest } from '@/lib/csrf'

const REQUEST_ID_RE = /^[A-Za-z0-9_\-:.]{8,128}$/

function resolveRequestId(request: NextRequest): string {
  const incoming = request.headers.get('x-request-id')?.trim()
  if (incoming && REQUEST_ID_RE.test(incoming)) return incoming
  return crypto.randomUUID()
}

// ── Dynamic-page slug guard ────────────────────────────────────────────────
// `notFound()`/`permanentRedirect()` thrown while rendering a streamed page
// produce HTTP 200 (Next adds <meta name="robots" content="noindex">), which is
// how published project URLs ended up excluded from Google. The check therefore
// has to happen before rendering, here in the proxy. A short-lived in-memory
// cache keeps the extra slug lookup off the hot path.
const SLUG_CACHE_TTL_MS = 60_000
const SLUG_CACHE_MAX = 500

type SlugResult =
  | { kind: 'ok' }
  | { kind: 'redirect'; target: string }
  | { kind: 'missing' }

const slugCache = new Map<string, { result: SlugResult; at: number }>()
let slugClient: ReturnType<typeof createClient> | null | undefined

function getSlugClient(): ReturnType<typeof createClient> | null {
  if (slugClient !== undefined) return slugClient
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  slugClient = url && key ? createClient(url, key) : null
  return slugClient
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** Returns the slug for `/prefix/<one segment>`, or null for anything else. */
function getSingleSlug(pathname: string, prefix: string): string | null {
  if (!pathname.startsWith(prefix)) return null
  const rest = pathname.slice(prefix.length)
  if (!rest || rest.includes('/')) return null
  return safeDecode(rest)
}

function cachedSlugResult(key: string): SlugResult | undefined {
  const entry = slugCache.get(key)
  if (!entry) return undefined
  // "missing" is cached briefly so a just-published project/blog doesn't 404 for a minute.
  const ttl = entry.result.kind === 'missing' ? 5_000 : SLUG_CACHE_TTL_MS
  if (Date.now() - entry.at > ttl) {
    slugCache.delete(key)
    return undefined
  }
  return entry.result
}

function rememberSlugResult(key: string, result: SlugResult) {
  if (slugCache.size >= SLUG_CACHE_MAX) {
    // Map preserves insertion order, so the first key is the oldest.
    const oldest = slugCache.keys().next().value
    if (oldest !== undefined) slugCache.delete(oldest)
  }
  slugCache.set(key, { result, at: Date.now() })
}

async function checkSlug(entity: 'project' | 'blog', slug: string): Promise<SlugResult> {
  // Mock-data mode has no DB to validate against; never 404 its pages.
  if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') return { kind: 'ok' }

  const cacheKey = `${entity}:${slug}`
  const cachedResult = cachedSlugResult(cacheKey)
  if (cachedResult) return cachedResult

  const supabase = getSlugClient()
  // Fail open: never 404 the whole site because env vars are missing.
  if (!supabase) return { kind: 'ok' }

  const table = entity === 'project' ? 'projects_public' : 'blogs'
  let query = supabase.from(table).select('slug').eq('slug', slug)
  if (entity === 'blog') {
    const now = new Date().toISOString()
    query = query.or(`and(status.eq.published,published_at.lte.${now}),and(status.eq.scheduled,scheduled_at.lte.${now})`)
  }

  const { data, error } = await query.limit(1)

  if (error) {
    // Infra/transient error → fail open; the page itself returns a 5xx so
    // Google retries instead of seeing a permanent 404.
    console.error(`[proxy] ${entity} slug check failed:`, error.message, error.code)
    return { kind: 'ok' }
  }

  if (data && data.length > 0) {
    const result: SlugResult = { kind: 'ok' }
    rememberSlugResult(cacheKey, result)
    return result
  }

  // Slug does not exist any more — was it renamed?
  const { data: redirect, error: redirectError } = await supabase
    .from('slug_redirects')
    .select('new_slug')
    .eq('entity_type', entity)
    .eq('old_slug', slug)
    .limit(1)

  let target: string | null = null
  if (redirectError) {
    // PGRST205 = table not created yet (migration pending). Treat as no redirect.
    if (redirectError.code !== 'PGRST205') {
      console.error(`[proxy] ${entity} slug redirect lookup failed:`, redirectError.message, redirectError.code)
    }
  } else {
    const rows = (redirect ?? []) as Array<{ new_slug: string }>
    target = rows[0]?.new_slug ?? null
  }

  if (target && target !== slug) {
    // Guard against a stale redirect whose destination was later renamed again.
    let targetQuery = supabase.from(table).select('slug').eq('slug', target)
    if (entity === 'blog') {
      const now = new Date().toISOString()
      targetQuery = targetQuery.or(`and(status.eq.published,published_at.lte.${now}),and(status.eq.scheduled,scheduled_at.lte.${now})`)
    }
    const { data: targetData } = await targetQuery.limit(1)
    if (targetData && targetData.length > 0) {
      const result: SlugResult = { kind: 'redirect', target }
      rememberSlugResult(cacheKey, result)
      return result
    }
  }

  const result: SlugResult = { kind: 'missing' }
  rememberSlugResult(cacheKey, result)
  return result
}

function notFoundResponse(): NextResponse {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Page not found — Propcinity</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FAFAF8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;text-align:center;padding:24px;color:#111"><div><p style="font-size:96px;font-weight:800;line-height:1;margin:0;color:#FF4500">404</p><h1 style="font-size:24px;margin:16px 0 8px">Page not found</h1><p style="color:#555;max-width:360px;margin:0 auto 28px">The page you are looking for doesn't exist or has been moved.</p><a href="/" style="display:inline-block;background:#FF4500;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px">Back to Home</a></div></body></html>`
  return new NextResponse(html, {
    status: 404,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function adminRobotsResponse(): NextResponse {
  return new NextResponse('User-agent: *\nDisallow: /\n', {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'x-robots-tag': 'noindex, nofollow',
      'cache-control': 'public, max-age=3600',
    },
  })
}

export async function proxy(request: NextRequest) {
  const requestId = resolveRequestId(request)
  const response = await handleProxy(request)
  if (!response.headers.has('x-request-id')) {
    response.headers.set('x-request-id', requestId)
  }
  return response
}

async function handleProxy(request: NextRequest): Promise<NextResponse> {
  const host = request.headers.get('host') ?? request.nextUrl.host
  const { pathname } = request.nextUrl

  // ── Dedicated Admin Subdomain (admin.propcinity.in / admin.localhost) ────
  if (isAdminHost(host)) {
    // Never expose agent portal paths on the admin host.
    if (pathname === '/agent' || pathname.startsWith('/agent/')) {
      return notFoundResponse()
    }
    if (pathname === '/api/agent' || pathname.startsWith('/api/agent/')) {
      return NextResponse.json(
        { error: 'Not found' },
        { status: 404, headers: { 'cache-control': 'no-store' } }
      )
    }

    // Never let search engines crawl or index the admin subdomain.
    if (pathname === '/robots.txt') {
      return adminRobotsResponse()
    }
    if (pathname === '/sitemap.xml' || pathname === '/llms.txt') {
      const res = notFoundResponse()
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }

    // API routes live at /api/* on the same origin; pass through without rewriting.
    if (pathname.startsWith('/api/')) {
      if (!isSameOriginRequest(request)) {
        return NextResponse.json(
          { error: 'Forbidden' },
          { status: 403, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } }
        )
      }
      const res = NextResponse.next({ request })
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }

    // Redirect legacy /admin or /admin/* paths on the subdomain to clean root URLs.
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      const cleanPath = pathname === '/admin' ? '/' : pathname.slice('/admin'.length)
      const cleanUrl = request.nextUrl.clone()
      cleanUrl.pathname = safeInternalPath(cleanPath, '/')
      const res = NextResponse.redirect(cleanUrl, 308)
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }

    // Enforce admin session before rewriting to internal /admin/* pages.
    const isLoginRoute = pathname === '/login' || pathname.startsWith('/login/')
    if (!isLoginRoute) {
      const isAdminAuthenticated = await isAdminAuthenticatedEdge(request)
      if (!isAdminAuthenticated) {
        const loginUrl = new URL('/login', request.url)
        const from = `${pathname}${request.nextUrl.search}`
        if (from && from !== '/') {
          loginUrl.searchParams.set('from', from)
        }
        const res = NextResponse.redirect(loginUrl)
        res.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return res
      }
    }

    // Rewrite clean subdomain paths (/, /leads, /login) → internal app/admin/* routes.
    const rewriteUrl = request.nextUrl.clone()
    rewriteUrl.pathname = pathname === '/' ? '/admin' : `/admin${pathname}`
    const res = NextResponse.rewrite(rewriteUrl)
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  // ── Dedicated Agent Subdomain (agent.propcinity.in / agent.localhost) ────
  if (isAgentHost(host)) {
    // Never expose admin UI or API on the agent host.
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      const res = notFoundResponse()
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }
    if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) {
      return NextResponse.json(
        { error: 'Not found' },
        { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } }
      )
    }

    // Never let search engines crawl or index the private agent portal.
    if (pathname === '/robots.txt') {
      return adminRobotsResponse()
    }
    if (pathname === '/sitemap.xml' || pathname === '/llms.txt') {
      const res = notFoundResponse()
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }

    // Agent API routes pass through on the same origin without rewriting.
    if (pathname.startsWith('/api/agent/')) {
      if (!isSameOriginRequest(request)) {
        return NextResponse.json(
          { error: 'Forbidden' },
          { status: 403, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } }
        )
      }
      const res = NextResponse.next({ request })
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }

    // Block unrelated API endpoints on the agent host.
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Not found' },
        { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } }
      )
    }

    // Redirect legacy /agent or /agent/* paths on the subdomain to clean root URLs.
    if (pathname === '/agent' || pathname.startsWith('/agent/')) {
      const cleanPath = pathname === '/agent' ? '/' : pathname.slice('/agent'.length)
      const cleanUrl = request.nextUrl.clone()
      cleanUrl.pathname = safeInternalPath(cleanPath, '/')
      const res = NextResponse.redirect(cleanUrl, 308)
      res.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return res
    }

    // Public agent routes (login & one-time invite onboarding) do not require a session.
    const isPublicAgentRoute =
      pathname === '/login' ||
      pathname.startsWith('/login/') ||
      pathname === '/setup' ||
      pathname.startsWith('/setup/')

    if (!isPublicAgentRoute) {
      const session = await getAgentSessionEdge(request)
      if (!session) {
        const loginUrl = new URL('/login', request.url)
        const from = `${pathname}${request.nextUrl.search}`
        if (from && from !== '/') {
          loginUrl.searchParams.set('from', from)
        }
        const res = NextResponse.redirect(loginUrl)
        res.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return res
      }

      // Enforce vertical access at the edge before rewriting.
      if ((pathname === '/loan' || pathname.startsWith('/loan/')) && !session.canAccessLoan) {
        const target = session.canAccessProperty ? '/property' : '/'
        const res = NextResponse.redirect(new URL(target, request.url))
        res.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return res
      }
      if ((pathname === '/property' || pathname.startsWith('/property/')) && !session.canAccessProperty) {
        const target = session.canAccessLoan ? '/loan' : '/'
        const res = NextResponse.redirect(new URL(target, request.url))
        res.headers.set('X-Robots-Tag', 'noindex, nofollow')
        return res
      }
    }

    // Rewrite clean subdomain paths (/, /loan, /property, /login, /setup) → internal app/agent/* routes.
    const rewriteUrl = request.nextUrl.clone()
    rewriteUrl.pathname = pathname === '/' ? '/agent' : `/agent${pathname}`
    const res = NextResponse.rewrite(rewriteUrl)
    res.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return res
  }

  // ── Public Domain (propcinity.in) — Hide admin & agent UI/API completely (404) ──
  if (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/agent' ||
    pathname.startsWith('/agent/')
  ) {
    return notFoundResponse()
  }
  if (
    pathname === '/api/admin' ||
    pathname.startsWith('/api/admin/') ||
    pathname === '/api/agent' ||
    pathname.startsWith('/api/agent/')
  ) {
    return NextResponse.json(
      { error: 'Not found' },
      { status: 404, headers: { 'cache-control': 'no-store' } }
    )
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  // Public detail pages: validate the slug before rendering so unknown slugs get
  // a real 404 and renamed ones a real 308 (see the note above `checkSlug`).
  // Router prefetches are allowed through; the real navigation re-runs the check.
  const isPrefetch = request.headers.get('next-router-prefetch') === '1'

  if (!isPrefetch) {
    const projectSlug = getSingleSlug(pathname, '/projects/')
    if (projectSlug) {
      const result = await checkSlug('project', projectSlug)
      if (result.kind === 'redirect') {
        return NextResponse.redirect(
          new URL(`/projects/${encodeURIComponent(result.target)}`, request.url),
          308
        )
      }
      if (result.kind === 'missing') return notFoundResponse()
      return NextResponse.next({ request })
    }

    const blogSlug = getSingleSlug(pathname, '/blogs/')
    if (blogSlug) {
      const result = await checkSlug('blog', blogSlug)
      if (result.kind === 'redirect') {
        return NextResponse.redirect(
          new URL(`/blogs/${encodeURIComponent(result.target)}`, request.url),
          308
        )
      }
      if (result.kind === 'missing') return notFoundResponse()
      return NextResponse.next({ request })
    }
  }

  // Only the landing page and signed-in sections need a session lookup.
  const isProtectedRoute =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/saved')

  if (pathname !== '/' && !isProtectedRoute) {
    return NextResponse.next({ request })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.warn('[proxy] Supabase env vars not set')
    return supabaseResponse
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({
          request,
        })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        )
      },
    },
  })

  // Determine auth state by validating the session against Supabase
  const { data: { user } } = await supabase.auth.getUser()

  // 1. Redirect signed-in users away from the marketing landing page (/) to their shortlist
  if (pathname === '/') {
    if (user) {
      const redirectResponse = NextResponse.redirect(new URL('/shortlist', request.url))
      // Transfer any refreshed Supabase cookies to the redirect response
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value, {
          path: cookie.path,
          domain: cookie.domain,
          maxAge: cookie.maxAge,
          secure: cookie.secure,
          sameSite: cookie.sameSite,
          httpOnly: cookie.httpOnly,
        })
      })
      return redirectResponse
    }
  }

  // 2. Redirect signed-out users from protected routes to the sign-in page, preserving the redirect target
  if (isProtectedRoute) {
    if (!user) {
      const signinUrl = new URL('/auth/signin', request.url)
      signinUrl.searchParams.set('next', pathname)
      const redirectResponse = NextResponse.redirect(signinUrl)
      // Transfer any refreshed Supabase cookies to the redirect response
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value, {
          path: cookie.path,
          domain: cookie.domain,
          maxAge: cookie.maxAge,
          secure: cookie.secure,
          sameSite: cookie.sameSite,
          httpOnly: cookie.httpOnly,
        })
      })
      return redirectResponse
    }
  }

  return supabaseResponse
}

// Match app routes, API routes (for host-scoped /api/admin 404), and crawler files
// (/robots.txt, /sitemap.xml, /llms.txt) while skipping Next internals, Sentry tunnel,
// and static asset files from public/. Public routes that don't need auth return immediately.
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|monitoring|.*\\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|css|m?js|map|webmanifest)$).*)',
  ],
}
