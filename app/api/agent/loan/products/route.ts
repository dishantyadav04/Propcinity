import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { agentApiReadLimiter, checkRateLimit } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { logger } from '@/lib/logger'

/**
 * GET /api/agent/loan/products
 * Read-only active lender rate sheet for loan agents quoting borrowers on calls.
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

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data, error } = await supabase
    .from('loan_products')
    .select(
      'id, product_type, interest_rate_min, interest_rate_max, woman_concession_pct, processing_fee_pct, processing_fee_flat, max_ltv_pct, max_tenure_years, min_loan_amount, max_loan_amount, kfs_url, penal_charges, rate_as_of, banks(id, name, short_name)',
    )
    .eq('is_active', true)
    .order('interest_rate_min', { ascending: true })

  if (error) {
    logger.error('[agent/loan/products] error:', { detail: error })
    return NextResponse.json({ error: 'Failed to load lender rates' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ products: data ?? [] }, { headers: noStore() })
}
