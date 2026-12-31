import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { ACTIVE_STATUSES } from '@/lib/lead-crm'
import { OPEN_LOAN_APPLICATION_STATUSES } from '@/lib/loan-application-schema'
import { logger } from '@/lib/logger'

const SAFE_ADVISOR_SELECT =
  'id, name, phone, email, is_active, can_access_loan, can_access_property, visibility_scope, portal_status, totp_enabled, totp_enabled_at, last_login_at, created_at'

export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: advisors, error } = await supabase
    .from('advisors')
    .select(SAFE_ADVISOR_SELECT)
    .order('is_active', { ascending: false })
    .order('name', { ascending: true })

  if (error) {
    logger.error('[admin/team] advisors error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  const now = new Date().toISOString()
  const countBase = () => supabase.from('leads').select('id', { count: 'exact', head: true })
  const loanCountBase = () =>
    supabase.from('loan_applications').select('id', { count: 'exact', head: true })

  try {
    const team = await Promise.all(
      (advisors ?? []).map(async (advisor) => {
        const [active, overdue, won, total, loanActive, loanDisbursed] = await Promise.all([
          countBase().eq('assigned_to', advisor.id).in('status', [...ACTIVE_STATUSES]),
          countBase()
            .eq('assigned_to', advisor.id)
            .in('status', [...ACTIVE_STATUSES])
            .not('next_follow_up_at', 'is', null)
            .lt('next_follow_up_at', now),
          countBase().eq('assigned_to', advisor.id).eq('status', 'closed_won'),
          countBase().eq('assigned_to', advisor.id),
          loanCountBase()
            .eq('assigned_to', advisor.id)
            .in('status', [...OPEN_LOAN_APPLICATION_STATUSES]),
          loanCountBase().eq('assigned_to', advisor.id).eq('status', 'disbursed'),
        ])

        return {
          ...advisor,
          stats: {
            active: active.count ?? 0,
            overdue: overdue.count ?? 0,
            won: won.count ?? 0,
            total: total.count ?? 0,
            loanActive: loanActive.count ?? 0,
            loanDisbursed: loanDisbursed.count ?? 0,
          },
        }
      })
    )

    return NextResponse.json({ team }, { headers: noStore() })
  } catch (err) {
    logger.error('[GET /api/admin/team]', { detail: err })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
