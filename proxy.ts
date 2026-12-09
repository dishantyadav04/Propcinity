// proxy.ts  ← Next.js 16 convention (replaces middleware.ts)
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticatedEdge } from '@/lib/admin-auth-edge'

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
    query = query.eq('status', 'published').lte('published_at', new Date().toISOString())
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
      targetQuery = targetQuery.eq('status', 'published').lte('published_at', new Date().toISOString())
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

function getNormalizedHost(request: NextRequest): string {
  const raw = request.headers.get('host') ?? request.nextUrl.host ?? ''
  return raw.split(':')[0]?.trim().toLowerCase() ?? ''
}

function getConfiguredHost(envValue: string | undefined): string | null {
  if (!envValue) return null
  return envValue.split(':')[0]?.trim().toLowerCase() || null
}

function isStaticOrApiPassthrough(pathname: string): boolean {
  return pathname.startsWith('/_next') || pathname.startsWith('/api')
}

function rewriteAdvisorSubdomain(request: NextRequest): NextResponse | null {
  const advisorHost = getConfiguredHost(process.env.ADVISOR_HOST)
  if (!advisorHost) return null
  if (getNormalizedHost(request) !== advisorHost) return null

  const { pathname } = request.nextUrl
  if (isStaticOrApiPassthrough(pathname) || pathname.startsWith('/advisor')) return null

  const url = request.nextUrl.clone()
  url.pathname = `/advisor${pathname === '/' ? '' : pathname}`
  const res = NextResponse.rewrite(url)
  res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  res.headers.set('Cache-Control', 'no-store')
  return res
}

async function handleAdminSubdomain(request: NextRequest): Promise<NextResponse | null> {
  const adminHost = getConfiguredHost(process.env.ADMIN_HOST)
  if (!adminHost) return null
  if (getNormalizedHost(request) !== adminHost) return null

  const { pathname } = request.nextUrl
  if (isStaticOrApiPassthrough(pathname)) return null

  const targetPathname = pathname.startsWith('/admin')
    ? pathname
    : `/admin${pathname === '/' ? '' : pathname}`

  const isLoginRoute =
    targetPathname === '/admin/login' || targetPathname.startsWith('/admin/login/')

  if (!isLoginRoute) {
    const isAdminAuthenticated = await isAdminAuthenticatedEdge(request)
    if (!isAdminAuthenticated) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('from', targetPathname)
      const redirectRes = NextResponse.redirect(loginUrl)
      redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow')
      redirectRes.headers.set('Cache-Control', 'no-store')
      return redirectRes
    }
  }

  const res =
    targetPathname === pathname
      ? NextResponse.next({ request })
      : NextResponse.rewrite(Object.assign(request.nextUrl.clone(), { pathname: targetPathname }))

  res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  res.headers.set('Cache-Control', 'no-store')
  return res
}

export async function proxy(request: NextRequest) {
  const adminSubdomainResponse = await handleAdminSubdomain(request)
  if (adminSubdomainResponse) return adminSubdomainResponse

  const subdomainRewrite = rewriteAdvisorSubdomain(request)
  if (subdomainRewrite) return subdomainRewrite

  let supabaseResponse = NextResponse.next({
    request,
  })

  const { pathname: earlyPathname } = request.nextUrl

  if (earlyPathname.startsWith('/admin')) {
    const isAdminRoute = earlyPathname === '/admin/login' || earlyPathname.startsWith('/admin/login/')
    if (!isAdminRoute) {
      const isAdminAuthenticated = await isAdminAuthenticatedEdge(request)
      if (!isAdminAuthenticated) {
        const loginUrl = new URL('/admin/login', request.url)
        loginUrl.searchParams.set('from', earlyPathname)
        const redirectRes = NextResponse.redirect(loginUrl)
        redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow')
        redirectRes.headers.set('Cache-Control', 'no-store')
        return redirectRes
      }
    }
  }

  // Public detail pages: validate the slug before rendering so unknown slugs get
  // a real 404 and renamed ones a real 308 (see the note above `checkSlug`).
  // Router prefetches are allowed through; the real navigation re-runs the check.
  const { pathname } = request.nextUrl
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

  // Legacy listing routes -> Consulting equivalents when consulting_shell is active
  const useConsultingRoutes = process.env.NEXT_PUBLIC_FLAG_CONSULTING_SHELL !== 'false'
  if (useConsultingRoutes && pathname === '/explore') {
    const target = new URL('/shortlist', request.url)
    target.search = request.nextUrl.search
    return NextResponse.redirect(target, 301)
  }
  if (useConsultingRoutes && pathname === '/compare') {
    const target = new URL('/decision-room', request.url)
    target.search = request.nextUrl.search
    return NextResponse.redirect(target, 301)
  }

  const isAdvisorPath = pathname.startsWith('/advisor')
  const isProtectedRoute =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/saved') ||
    pathname.startsWith('/case')

  if (pathname !== '/' && !isProtectedRoute && !isAdvisorPath && !pathname.startsWith('/admin')) {
    return NextResponse.next({ request })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.warn('[proxy] Supabase env vars not set')
    if (isAdvisorPath || pathname.startsWith('/admin')) {
      supabaseResponse.headers.set('X-Robots-Tag', 'noindex, nofollow')
      supabaseResponse.headers.set('Cache-Control', 'no-store')
    }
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

  // 1. Redirect signed-in users away from the marketing landing page (/) to /case (or /dashboard)
  const useCaseHome = process.env.NEXT_PUBLIC_FLAG_CASE_FILE !== 'false'
  if (pathname === '/') {
    if (user) {
      const redirectResponse = NextResponse.redirect(
        new URL(useCaseHome ? '/case' : '/dashboard', request.url)
      )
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

  // 1b. When consulting case file flag is active, send /dashboard to /case
  if (useCaseHome && pathname === '/dashboard' && user) {
    const redirectResponse = NextResponse.redirect(new URL('/case', request.url))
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

  if (isAdvisorPath || pathname.startsWith('/admin')) {
    supabaseResponse.headers.set('X-Robots-Tag', 'noindex, nofollow')
    supabaseResponse.headers.set('Cache-Control', 'no-store')
  }

  return supabaseResponse
}

// Match page routes (excluding static assets & API routes) so admin/advisor subdomain
// clean paths (e.g. admin.propcinity.in/leads, advisor.propcinity.in/cases) are rewritten,
// while non-target main-domain routes fast-exit before any Supabase call.
export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|woff|woff2)$).*)',
  ],
}
