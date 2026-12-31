import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { agentApiReadLimiter, checkRateLimit } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import {
  LOAN_APPLICATION_STATUSES,
  type LoanApplicationStatusValue,
} from '@/lib/loan-application-schema'
import { adminListLoanApplications } from '@/services/loan-applications'
import { logger } from '@/lib/logger'

/**
 * GET /api/agent/loan/applications
 * Lists loan applications strictly scoped to the signed-in loan agent
 * (or the unassigned pool when visibility_scope === 'team_pool' and pool=unassigned).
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

  const params = request.nextUrl.searchParams
  const rawStatus = params.get('status')
  const search = params.get('q') ?? undefined
  const pool = params.get('pool') === 'unassigned'

  if (pool && agent.visibilityScope !== 'team_pool') {
    return NextResponse.json(
      { error: 'Unassigned pool access is not enabled for your account.' },
      { status: 403, headers: noStore() },
    )
  }

  let status: LoanApplicationStatusValue | undefined
  if (rawStatus && rawStatus !== 'all') {
    if (!(LOAN_APPLICATION_STATUSES as readonly string[]).includes(rawStatus)) {
      return NextResponse.json({ error: 'Invalid status filter' }, { status: 400, headers: noStore() })
    }
    status = rawStatus as LoanApplicationStatusValue
  }

  try {
    const applications = await adminListLoanApplications({
      status,
      search,
      assignedTo: pool ? 'unassigned' : agent.id,
      limit: 50,
    })
    return NextResponse.json(
      { applications, canClaimPool: agent.visibilityScope === 'team_pool' },
      { headers: noStore() },
    )
  } catch (err) {
    logger.error('[agent/loan/applications] list error:', { detail: err })
    return NextResponse.json(
      { error: 'Failed to load loan applications' },
      { status: 500, headers: noStore() },
    )
  }
}
