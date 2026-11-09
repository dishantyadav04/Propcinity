import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { ACTIVE_STATUSES } from '@/lib/lead-crm'

export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: advisors, error } = await supabase
    .from('advisors')
    .select('*')
    .order('is_active', { ascending: false })
    .order('name', { ascending: true })

  if (error) {
    console.error('[admin/team] advisors error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  const now = new Date().toISOString()
  const countBase = () => supabase.from('leads').select('id', { count: 'exact', head: true })

  try {
    const team = await Promise.all(
      (advisors ?? []).map(async (advisor) => {
        const [active, overdue, won, total] = await Promise.all([
          countBase().eq('assigned_to', advisor.id).in('status', [...ACTIVE_STATUSES]),
          countBase()
            .eq('assigned_to', advisor.id)
            .in('status', [...ACTIVE_STATUSES])
            .not('next_follow_up_at', 'is', null)
            .lt('next_follow_up_at', now),
          countBase().eq('assigned_to', advisor.id).eq('status', 'closed_won'),
          countBase().eq('assigned_to', advisor.id),
        ])

        return {
          ...advisor,
          stats: {
            active: active.count ?? 0,
            overdue: overdue.count ?? 0,
            won: won.count ?? 0,
            total: total.count ?? 0,
          },
        }
      })
    )

    return NextResponse.json({ team }, { headers: noStore() })
  } catch (err) {
    console.error('[GET /api/admin/team]', err)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
