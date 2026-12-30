// app/api/projects/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { getPublishedProjects } from '@/services/projects'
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
  const excludeIds = rawExclude.filter(id => UUID_REGEX.test(id)).sort()

  const num = (v: string | null) => {
    if (!v) return undefined
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0) return undefined
    return Math.min(Math.round(n / 500000) * 500000, 1_000_000_000) // bucket to ₹5L
  }
  const ALLOWED_TYPES = new Set(['apartment', 'villa', 'plot'])
  const filters = {
    budgetMin: num(searchParams.get('budgetMin')),
    budgetMax: num(searchParams.get('budgetMax')),
    propertyTypes: searchParams.get('types')?.split(',').filter((t) => ALLOWED_TYPES.has(t)).sort(),
    excludeIds: excludeIds.slice(0, 50),
  }

  // Cache key encodes every filter that changes the result set, so two
  // different filter combos never collide in Redis.
  const cacheKey = `projects:list:${JSON.stringify(filters)}`

  const projects = await cached(
    cacheKey,
    2 * 60 * 1000, // 2 min fresh
    () => getPublishedProjects(filters),
    { staleWhileRevalidateMs: 5 * 60 * 1000 } // serve stale up to 5 more minutes while refreshing
  )

  return jsonWithEtag(request, projects, { headers: CACHE_PRESETS.LISTING })
}