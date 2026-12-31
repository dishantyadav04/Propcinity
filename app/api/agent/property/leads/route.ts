import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { agentApiReadLimiter, checkRateLimit } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { applyLeadFilters, applyLeadSort } from '@/lib/lead-filters'
import { logger } from '@/lib/logger'

const LEAD_SELECT =
  '*, projects(name, location, city, slug), advisors(id, name)'

/**
 * GET /api/agent/property/leads
 * Lists property leads (`lead_vertical = 'property'`) strictly scoped to the
 * signed-in property agent (or unassigned pool if visibility_scope === 'team_pool').
 * Bulk CSV exports are deliberately disallowed on the agent portal.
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

  const incoming = request.nextUrl.searchParams
  const pool = incoming.get('pool') === 'unassigned'
  if (pool && agent.visibilityScope !== 'team_pool') {
    return NextResponse.json(
      { error: 'Unassigned pool access is not enabled for your account.' },
      { status: 403, headers: noStore() },
    )
  }

  const scopedParams = new URLSearchParams(incoming.toString())
  scopedParams.set('assigned', pool ? 'unassigned' : agent.id)
  scopedParams.delete('format')

  const page = Math.max(1, parseInt(incoming.get('page') || '1', 10) || 1)
  const pageSize = Math.min(25, Math.max(10, parseInt(incoming.get('pageSize') || '20', 10) || 20))
  const offset = (page - 1) * pageSize

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const base = supabase
    .from('leads')
    .select(LEAD_SELECT, { count: 'exact' })
    .eq('lead_vertical', 'property')

  const { data, count, error } = await applyLeadSort(
    applyLeadFilters(base, scopedParams),
    incoming.get('sort') ?? 'priority',
  ).range(offset, offset + pageSize - 1)

  if (error) {
    logger.error('[agent/property/leads] query error:', { detail: error })
    return NextResponse.json(
      { error: 'Failed to load property leads' },
      { status: 500, headers: noStore() },
    )
  }

  return NextResponse.json(
    {
      leads: data ?? [],
      total: count ?? 0,
      page,
      pageSize,
      canClaimPool: agent.visibilityScope === 'team_pool',
    },
    { headers: noStore() },
  )
}
