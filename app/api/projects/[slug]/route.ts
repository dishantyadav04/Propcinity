import { NextRequest, NextResponse } from 'next/server'
import { getProjectBySlug } from '@/services/projects'
import { cached } from '@/lib/server-cache'
import { CACHE_PRESETS, noStore } from '@/lib/cache-control'
import { jsonWithEtag } from '@/lib/http-etag'
import { publicReadLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { limited } = await checkRateLimit(publicReadLimiter, `project:${getClientIp(req)}`)
  if (limited) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: noStore() })

  const { slug } = await params
  if (!SLUG_REGEX.test(slug)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404, headers: noStore() })
  }
  try {
    const project = await cached(
      `projects:detail:${slug}`,
      5 * 60 * 1000,
      () => getProjectBySlug(slug),
      { staleWhileRevalidateMs: 10 * 60 * 1000 }
    )
    if (!project) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: noStore() })
    return jsonWithEtag(req, project, { headers: CACHE_PRESETS.DETAIL })
  } catch {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503, headers: noStore() })
  }
}