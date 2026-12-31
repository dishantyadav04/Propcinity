import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { uuidParamSchema } from '@/lib/bank-schema'
import { LOAN_APPLICATION_STATUSES } from '@/lib/loan-application-schema'
import { adminUpdateLoanApplication } from '@/services/loan-applications'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { logger } from '@/lib/logger'

const agentAppPatchSchema = z
  .object({
    claim: z.boolean().optional(),
    status: z.enum(LOAN_APPLICATION_STATUSES).optional(),
    note: z.string().trim().max(500).nullable().optional(),
    next_follow_up_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine(
    (d) =>
      d.claim === true ||
      d.status !== undefined ||
      d.next_follow_up_at !== undefined ||
      Boolean(d.note?.trim()),
    { message: 'Provide an action to perform' },
  )

/**
 * PATCH /api/agent/loan/applications/[id]
 * Claims an unassigned application (when team_pool is enabled) or updates
 * status/notes/follow-up on an application owned by this loan agent.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const agent = await requireAgentSession(request, 'loan')
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const { id } = await context.params
  const parsedId = uuidParamSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid application id' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = agentAppPatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
      { status: 400, headers: noStore() },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('loan_applications')
    .select('id, assigned_to, status')
    .eq('id', parsedId.data)
    .maybeSingle()

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404, headers: noStore() })
  }

  const currentAssignee = existing.assigned_to as string | null

  if (parsed.data.claim) {
    if (agent.visibilityScope !== 'team_pool') {
      return NextResponse.json(
        { error: 'Pool claiming is not enabled for your account.' },
        { status: 403, headers: noStore() },
      )
    }
    if (currentAssignee && currentAssignee !== agent.id) {
      return NextResponse.json(
        { error: 'This application was already claimed by another agent.' },
        { status: 409, headers: noStore() },
      )
    }
  } else if (currentAssignee !== agent.id) {
    return NextResponse.json(
      { error: 'You can only update loan applications assigned to you.' },
      { status: 403, headers: noStore() },
    )
  }

  try {
    const actor = { id: agent.id, name: agent.name }
    const result = await adminUpdateLoanApplication(parsedId.data, {
      status: parsed.data.status,
      note: parsed.data.note,
      assigned_to: parsed.data.claim ? agent.id : undefined,
      next_follow_up_at: parsed.data.next_follow_up_at,
      actor,
    })

    if (!result) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404, headers: noStore() })
    }

    await logAdminAction(
      request,
      {
        action: parsed.data.claim
          ? 'loan_application.claimed'
          : 'loan_application.status_updated',
        entityType: 'loan_application',
        entityId: result.application.id,
        summary: parsed.data.claim
          ? `${agent.name} claimed loan application ${result.application.id.slice(0, 8)}`
          : `${agent.name} updated loan application ${result.application.id.slice(0, 8)} to ${result.application.status}`,
        meta: {
          bankName: result.application.bankName,
          previousStatus: result.previousStatus,
          status: result.application.status,
        },
        diff: shallowDiff(
          { status: result.previousStatus },
          { status: result.application.status },
        ),
      },
      actor,
    )

    return NextResponse.json({ application: result.application }, { headers: noStore() })
  } catch (err) {
    logger.error('[agent/loan/applications/:id] update error:', { detail: err })
    return NextResponse.json(
      { error: 'Failed to update loan application' },
      { status: 500, headers: noStore() },
    )
  }
}
