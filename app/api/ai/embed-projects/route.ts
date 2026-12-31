import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { generateEmbedding } from '@/services/recommendations'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { logger } from '@/lib/logger'
import { aiEmbedLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'

// POST /api/ai/embed-projects — Generate embeddings for all published projects
// Should be called once after deployment, or when new projects are added
export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = await checkRateLimit(aiEmbedLimiter, `ai-embed:${getClientIp(request)}`)
  if (rl.limited) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Service unavailable' }, { status: 503 })

  // Get all published projects without embeddings
  const { data: projects, error } = await supabase
    .from('projects')
    .select('id, name, location, city, tagline, description, builder_name, rera_status, possession_date, pros, cons, amenities, construction_status')
    .eq('is_published', true)
    .is('embedding', null)

  if (error) {
    logger.error('[embed-projects] DB query failed:', { detail: error })
    return NextResponse.json({ error: 'Failed to load projects' }, { status: 500 })
  }
  if (!projects?.length) return NextResponse.json({ message: 'All projects already have embeddings', count: 0 })

  let embedded = 0
  let failed = 0

  for (const project of projects) {
    const text = [
      `${project.name} in ${project.location}, ${project.city}`,
      project.tagline,
      project.description?.slice(0, 500),
      `Builder: ${project.builder_name}`,
      `RERA: ${project.rera_status}`,
      `Possession: ${project.possession_date || 'TBA'}`,
      `Status: ${project.construction_status}`,
      project.pros?.length ? `Pros: ${project.pros.join('; ')}` : '',
      project.cons?.length ? `Cons: ${project.cons.join('; ')}` : '',
      project.amenities?.length ? `Amenities: ${project.amenities.slice(0, 10).join(', ')}` : '',
    ].filter(Boolean).join('. ')

    const embedding = await generateEmbedding(text)
    if (!embedding) {
      failed++
      continue
    }

    const { error: updateError } = await supabase
      .from('projects')
      .update({ embedding })
      .eq('id', project.id)

    if (updateError) {
      logger.error(`[embed-projects] Failed for ${project.name}:`, { detail: updateError.message })
      failed++
    } else {
      embedded++
    }
  }

  return NextResponse.json({
    message: `Embedded ${embedded} projects, ${failed} failed`,
    embedded,
    failed,
    total: projects.length,
  })
}
