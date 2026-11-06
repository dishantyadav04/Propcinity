import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const now = new Date().toISOString()

  const [newLeads, overdue, unreadContact] = await Promise.all([
    supabase.from('leads').select('*', { count: 'exact', head: true }).eq('status', 'new'),
    supabase
      .from('leads')
      .select('*', { count: 'exact', head: true })
      .not('next_follow_up_at', 'is', null)
      .lt('next_follow_up_at', now),
    supabase.from('contact_messages').select('*', { count: 'exact', head: true }).eq('status', 'new'),
  ])

  return NextResponse.json({
    leadsAttention: (newLeads.count ?? 0) + (overdue.count ?? 0),
    leadsNew: newLeads.count ?? 0,
    leadsOverdue: overdue.count ?? 0,
    unreadContact: unreadContact.count ?? 0,
  }, { headers: noStore() })
}
