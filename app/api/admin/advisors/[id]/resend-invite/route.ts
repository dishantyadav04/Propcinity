import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { advisorInviteLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rate = await checkRateLimit(advisorInviteLimiter, getClientIp(req))
  if (rate.limited) {
    return NextResponse.json(
      { error: 'Too many invite requests', retryAfter: rate.retryAfter },
      { status: 429, headers: noStore() },
    )
  }

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid advisor id' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: advisor } = await supabase
    .from('advisors')
    .select('id, name, email, is_active, onboarded_at')
    .eq('id', id)
    .maybeSingle()

  if (!advisor || !advisor.email) {
    return NextResponse.json({ error: 'Advisor email not found' }, { status: 404 })
  }
  if (!advisor.is_active) {
    return NextResponse.json({ error: 'Reactivate advisor before resending invite' }, { status: 400 })
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_ADVISOR_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    'https://propcinity.in'

  const { error } = await supabase.auth.admin.inviteUserByEmail(advisor.email, {
    redirectTo: `${siteUrl.replace(/\/$/, '')}/advisor/accept-invite`,
    data: { name: advisor.name },
  })

  if (error) {
    console.error('[admin/advisors/resend-invite] failed:', error.message)
    return NextResponse.json({ error: 'Could not resend invite email' }, { status: 500 })
  }

  await supabase
    .from('advisors')
    .update({ invited_at: new Date().toISOString() })
    .eq('id', id)

  await logAdminAction(req, {
    action: 'advisor.invite_resent',
    entityType: 'advisor',
    entityId: id,
    summary: `Resent invite email to ${advisor.name}`,
  })

  return NextResponse.json({ sent: true }, { headers: noStore() })
}
