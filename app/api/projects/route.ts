// app/api/projects/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { getPublishedProjects, getPublishedProjectsPaginated } from '@/services/projects'
import { cached } from '@/lib/server-cache'
import { CACHE_PRESETS } from '@/lib/cache-control'
import { jsonWithEtag } from '@/lib/http-etag'
import { publicReadLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  const { limited } = await checkRateLimit(publicReadLimiter, `projects:${getClientIp(request)}`)
  if (limited) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })

  const { searchParams } = new URL(request.url)
  const rawExclude = searchParams.get('exclude')?.split(',').filter(Boolean) ?? []
  const excludeIds = rawExclude.filter((id) => UUID_REGEX.test(id)).sort()

  const num = (v: string | null) => {
    if (!v) return undefined
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0) return undefined
    return Math.min(Math.round(n / 500000) * 500000, 1_000_000_000) // bucket to ₹5L
  }
  const ALLOWED_TYPES = new Set(['apartment', 'villa', 'plot'])
  const city = searchParams.get('city')?.trim().slice(0, 80) || undefined
  const slim = searchParams.get('fields') === 'card'

  const rawPage = searchParams.get('page')
  const rawLimit = searchParams.get('limit')
  const wantsPagination = rawPage !== null || rawLimit !== null

  const filters = {
    budgetMin: num(searchParams.get('budgetMin')),
    budgetMax: num(searchParams.get('budgetMax')),
    propertyTypes: searchParams.get('types')?.split(',').filter((t) => ALLOWED_TYPES.has(t)).sort(),
    excludeIds: excludeIds.slice(0, 50),
    city,
    slim,
  }

  if (wantsPagination) {
    const page = Math.max(1, parseInt(rawPage ?? '1', 10) || 1)
    const limit = Math.min(60, Math.max(1, parseInt(rawLimit ?? '24', 10) || 24))
    const cacheKey = `projects:list:v2:${JSON.stringify({ ...filters, slim: slim || true, page, limit })}`

    const paginated = await cached(
      cacheKey,
      2 * 60 * 1000,
      () => getPublishedProjectsPaginated({ ...filters, slim: slim || true, page, limit }),
      { staleWhileRevalidateMs: 5 * 60 * 1000 },
    )

    return jsonWithEtag(request, paginated, { headers: CACHE_PRESETS.LISTING })
  }

  // Backward-compatible unpaginated response for existing callers
  const cacheKey = `projects:list:${JSON.stringify(filters)}`

  const projects = await cached(
    cacheKey,
    2 * 60 * 1000,
    () => getPublishedProjects(filters),
    { staleWhileRevalidateMs: 5 * 60 * 1000 },
  )

  return jsonWithEtag(request, projects, { headers: CACHE_PRESETS.LISTING })
}
