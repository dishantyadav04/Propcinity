import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { agentApiReadLimiter, checkRateLimit } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { logger } from '@/lib/logger'
import { sanitizePostgrestSearch } from '@/lib/postgrest-sanitize'

/**
 * GET /api/agent/property/projects
 * Read-only catalog of published projects so property agents can inspect RERA
 * status, possession, bank approvals, and copy shareable client links.
 */
export async function GET(request: NextRequest) {
  const agent = await requireAgentSession(request, 'property')
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const rl = await checkRateLimit(agentApiReadLimiter, `agent-read:${agent.id}`)
  if (rl.limited) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429, headers: noStore() })
  }

  const q = sanitizePostgrestSearch(request.nextUrl.searchParams.get('q'))

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  let query = supabase
    .from('projects_public')
    .select(
      'id, slug, name, builder_name, location, city, rera_id, rera_status, possession_date, construction_status, bank_approvals, brochure_url',
    )
    .order('updated_at', { ascending: false })
    .limit(60)

  if (q) {
    query = query.or(`name.ilike.%${q}%,location.ilike.%${q}%,builder_name.ilike.%${q}%`)
  }

  const { data, error } = await query
  if (error) {
    logger.error('[agent/property/projects] query error:', { detail: error })
    return NextResponse.json({ error: 'Failed to load projects' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ projects: data ?? [] }, { headers: noStore() })
}
