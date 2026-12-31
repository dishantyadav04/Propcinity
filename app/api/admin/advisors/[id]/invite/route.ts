import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { generateInviteToken, isAgentCryptoConfigured } from '@/lib/agent-auth'
import { agentSiteUrl } from '@/lib/agent-host'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { sendAgentInviteEmail } from '@/lib/resend'
import { uuidParamSchema } from '@/lib/bank-schema'
import { logger } from '@/lib/logger'

/**
 * POST /api/admin/advisors/[id]/invite
 * Issues a single-use 48-hour onboarding link (password + mandatory TOTP setup),
 * stores only its SHA-256 hash in `advisors`, and emails the agent via Resend.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  if (!isAgentCryptoConfigured()) {
    return NextResponse.json(
      { error: 'Agent portal security keys (AGENT_SESSION_SECRET / AGENT_TOTP_ENCRYPTION_KEY) are not configured.' },
      { status: 503, headers: noStore() },
    )
  }

  const { id } = await context.params
  const parsedId = uuidParamSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid advisor id' }, { status: 400, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: advisor, error: fetchError } = await supabase
    .from('advisors')
    .select('id, name, email, is_active, can_access_loan, can_access_property')
    .eq('id', parsedId.data)
    .maybeSingle()

  if (fetchError || !advisor) {
    return NextResponse.json({ error: 'Advisor not found' }, { status: 404, headers: noStore() })
  }
  if (!advisor.is_active) {
    return NextResponse.json(
      { error: 'Reactivate this advisor before sending an invite' },
      { status: 400, headers: noStore() },
    )
  }
  if (!advisor.email) {
    return NextResponse.json(
      { error: 'Add an email address to this advisor before inviting them' },
      { status: 400, headers: noStore() },
    )
  }
  if (!advisor.can_access_loan && !advisor.can_access_property) {
    return NextResponse.json(
      { error: 'Assign at least one role (Loan or Property) before inviting' },
      { status: 400, headers: noStore() },
    )
  }

  const { rawToken, tokenHash, expiresAt } = generateInviteToken()

  const { error: updateError } = await supabase
    .from('advisors')
    .update({
      portal_status: 'invited',
      invite_token_hash: tokenHash,
      invite_expires_at: expiresAt,
    })
    .eq('id', advisor.id)

  if (updateError) {
    logger.error('[admin/advisors/invite] update error:', { detail: updateError })
    return NextResponse.json({ error: 'Failed to create invite' }, { status: 500, headers: noStore() })
  }

  const setupUrl = agentSiteUrl(`/setup?token=${encodeURIComponent(rawToken)}`)
  const roles = [
    ...(advisor.can_access_property ? ['Property Desk'] : []),
    ...(advisor.can_access_loan ? ['Loan Desk'] : []),
  ]

  let emailSent = false
  try {
    emailSent = await sendAgentInviteEmail({
      name: String(advisor.name),
      email: String(advisor.email),
      setupUrl,
      roles,
    })
  } catch (err) {
    logger.error('[admin/advisors/invite] email failed:', { detail: err })
  }

  await logAdminAction(request, {
    action: 'advisor.invited',
    entityType: 'advisor',
    entityId: String(advisor.id),
    summary: `Sent agent portal invite to ${advisor.name} (${advisor.email})`,
    meta: { email: advisor.email, roles, emailSent, expiresAt },
  })

  return NextResponse.json(
    { setupUrl, expiresAt, emailSent },
    { headers: noStore() },
  )
}
