import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import {
  checkRateLimit,
  getClientIp,
  projectViewLimiter,
} from '@/lib/rate-limit'
import { isBotUserAgent } from '@/lib/project-view'
import { logger } from '@/lib/logger'

const slugSchema = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

type RouteContext = { params: Promise<{ slug: string }> }

export async function POST(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params
  if (!slugSchema.safeParse(slug).success) {
    return NextResponse.json({ error: 'Invalid project' }, { status: 400 })
  }

  // Bots still get a 200 so crawlers never retry, but nothing is counted.
  if (isBotUserAgent(request.headers.get('user-agent'))) {
    return NextResponse.json({ tracked: false }, { headers: noStore() })
  }

  const limit = await checkRateLimit(projectViewLimiter, getClientIp(request))
  if (limit.limited) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: { ...noStore(), 'Retry-After': String(limit.retryAfter ?? 60) } },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500 })
  }

  try {
    const { data: project, error: lookupError } = await supabase
      .from('projects_public')
      .select('id')
      .eq('slug', slug)
      .maybeSingle()

    if (lookupError) throw lookupError
    if (!project) {
      return NextResponse.json({ error: 'Not found' }, { status: 404, headers: noStore() })
    }

    const { error } = await supabase.rpc('increment_project_view', {
      p_project_id: project.id,
    })
    if (error) throw error

    return NextResponse.json({ tracked: true }, { headers: noStore() })
  } catch (error) {
    logger.error('[projects/:slug/view] error:', { detail: error })
    return NextResponse.json({ error: 'Could not record view' }, { status: 500, headers: noStore() })
  }
}
