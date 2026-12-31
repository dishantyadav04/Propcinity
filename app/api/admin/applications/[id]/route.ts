import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { uuidParamSchema } from '@/lib/bank-schema'
import { adminApplicationPatchSchema } from '@/lib/loan-application-schema'
import { getActor } from '@/lib/lead-crm'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { adminUpdateLoanApplication } from '@/services/loan-applications'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** PATCH /api/admin/applications/[id] — update status/assignment, add note, log event + audit */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const { id } = await context.params
  const idParsed = uuidParamSchema.safeParse(id)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid application id is required' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = adminApplicationPatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid status update payload' },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const supabase = createAdminSupabaseClient()
    const actor = supabase ? await getActor(request, supabase) : { id: null, name: 'Admin' }
    const result = await adminUpdateLoanApplication(idParsed.data, {
      ...parsed.data,
      actor,
    })
    if (!result) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404, headers: noStore() })
    }

    await logAdminAction(request, {
      action:
        parsed.data.assigned_to !== undefined && parsed.data.status === undefined
          ? 'loan_application.assigned'
          : 'loan_application.status_updated',
      entityType: 'loan_application',
      entityId: result.application.id,
      summary:
        parsed.data.assigned_to !== undefined && parsed.data.status === undefined
          ? `Assigned loan application ${result.application.id.slice(0, 8)} to ${result.application.assignedAdvisorName ?? 'Unassigned'}`
          : `Updated loan application ${result.application.id.slice(0, 8)} to ${result.application.status}`,
      meta: {
        bankName: result.application.bankName,
        previousStatus: result.previousStatus,
        status: result.application.status,
        assignedTo: result.application.assignedTo ?? null,
        hasNote: Boolean(parsed.data.note?.trim()),
      },
      diff: shallowDiff(
        { status: result.previousStatus },
        { status: result.application.status },
      ),
    })

    return NextResponse.json({ application: result.application }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/applications] update error')
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to update loan application' }, { status: 500, headers: noStore() })
  }
}
