import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { agentApiReadLimiter, checkRateLimit } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { applyLeadFilters, applyLeadSort } from '@/lib/lead-filters'
import { logger } from '@/lib/logger'

const LOAN_CALLBACK_SELECT =
  '*, projects(name, location, city), advisors(id, name), loan_products(id, product_type, banks(name))'

/**
 * GET /api/agent/loan/callbacks
 * Lists loan callback leads (`lead_vertical = 'loan'`) scoped strictly to the
 * authenticated loan agent (or unassigned pool if enabled).
 */
export async function GET(request: NextRequest) {
  const agent = await requireAgentSession(request, 'loan')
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

  // Enforce strict server-side assignment scoping (ignore client-supplied `assigned`)
  const scopedParams = new URLSearchParams(incoming.toString())
  scopedParams.set('assigned', pool ? 'unassigned' : agent.id)

  const page = Math.max(1, parseInt(incoming.get('page') || '1', 10) || 1)
  const pageSize = Math.min(25, Math.max(10, parseInt(incoming.get('pageSize') || '20', 10) || 20))
  const offset = (page - 1) * pageSize

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const base = supabase
    .from('leads')
    .select(LOAN_CALLBACK_SELECT, { count: 'exact' })
    .eq('lead_vertical', 'loan')

  const { data, count, error } = await applyLeadSort(
    applyLeadFilters(base, scopedParams),
    incoming.get('sort') ?? 'priority',
  ).range(offset, offset + pageSize - 1)

  if (error) {
    logger.error('[agent/loan/callbacks] query error:', { detail: error })
    return NextResponse.json(
      { error: 'Failed to load loan callbacks' },
      { status: 500, headers: noStore() },
    )
  }

  return NextResponse.json(
    { leads: data ?? [], total: count ?? 0, page, pageSize },
    { headers: noStore() },
  )
}
