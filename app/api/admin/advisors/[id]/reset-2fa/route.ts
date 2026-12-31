import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  clearPendingTotpEnrollment,
  generateInviteToken,
  isAgentCryptoConfigured,
  revokeAllAgentSessions,
} from '@/lib/agent-auth'
import { agentSiteUrl } from '@/lib/agent-host'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { sendAgentInviteEmail, sendAgentSecurityAlert } from '@/lib/resend'
import { uuidParamSchema } from '@/lib/bank-schema'
import { logger } from '@/lib/logger'

/**
 * POST /api/admin/advisors/[id]/reset-2fa
 * Clears encrypted TOTP secret & recovery codes, revokes all active agent
 * sessions immediately, increments session_version, and issues a fresh
 * 48-hour re-enrollment link.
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
      { error: 'Agent portal security keys are not configured.' },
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
    .select('id, name, email, is_active, can_access_loan, can_access_property, session_version')
    .eq('id', parsedId.data)
    .maybeSingle()

  if (fetchError || !advisor) {
    return NextResponse.json({ error: 'Advisor not found' }, { status: 404, headers: noStore() })
  }
  if (!advisor.email) {
    return NextResponse.json(
      { error: 'Advisor has no email configured for re-enrollment' },
      { status: 400, headers: noStore() },
    )
  }

  const { rawToken, tokenHash, expiresAt } = generateInviteToken()

  const { error: updateError } = await supabase
    .from('advisors')
    .update({
      totp_secret_encrypted: null,
      totp_enabled: false,
      totp_enabled_at: null,
      portal_status: 'invited',
      invite_token_hash: tokenHash,
      invite_expires_at: expiresAt,
      session_version: Number(advisor.session_version ?? 1) + 1,
    })
    .eq('id', advisor.id)

  if (updateError) {
    logger.error('[admin/advisors/reset-2fa] update error:', { detail: updateError })
    return NextResponse.json({ error: 'Failed to reset 2FA' }, { status: 500, headers: noStore() })
  }

  await Promise.all([
    supabase.from('advisor_recovery_codes').delete().eq('advisor_id', advisor.id),
    revokeAllAgentSessions(String(advisor.id)),
    clearPendingTotpEnrollment(String(advisor.id)),
  ])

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
      isReset: true,
    })
  } catch (err) {
    logger.error('[admin/advisors/reset-2fa] email failed:', { detail: err })
  }

  await Promise.all([
    logAdminAction(request, {
      action: 'advisor.totp_reset',
      entityType: 'advisor',
      entityId: String(advisor.id),
      summary: `Reset 2FA & revoked sessions for ${advisor.name}`,
      meta: { email: advisor.email, emailSent, expiresAt },
    }),
    sendAgentSecurityAlert({
      subject: `2FA reset for ${advisor.name}`,
      agentName: String(advisor.name),
      agentEmail: String(advisor.email),
      detail: 'Administrator cleared TOTP secret, deleted recovery codes, and revoked all sessions.',
    }),
  ])

  return NextResponse.json(
    { setupUrl, expiresAt, emailSent },
    { headers: noStore() },
  )
}
