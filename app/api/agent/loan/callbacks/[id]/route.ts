import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import {
  LeadConflictError,
  LeadTransitionError,
  leadActivitySchema,
  leadPatchSchema,
  mutateLead,
} from '@/lib/lead-crm'
import { uuidParamSchema } from '@/lib/bank-schema'
import { logger } from '@/lib/logger'

const callbackPatchSchema = z.object({
  claim: z.boolean().optional(),
  patch: leadPatchSchema.optional(),
  activity: leadActivitySchema.optional(),
})

/**
 * PATCH /api/agent/loan/callbacks/[id]
 * Claims an unassigned loan callback (if team_pool) or logs activity / updates
 * status on a loan callback assigned to this loan agent.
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
    return NextResponse.json({ error: 'Invalid callback id' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = callbackPatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update payload' }, { status: 400, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: current } = await supabase
    .from('leads')
    .select('id, assigned_to, lead_vertical')
    .eq('id', parsedId.data)
    .eq('lead_vertical', 'loan')
    .maybeSingle()

  if (!current) {
    return NextResponse.json({ error: 'Loan callback not found' }, { status: 404, headers: noStore() })
  }

  const assignee = current.assigned_to as string | null
  if (parsed.data.claim) {
    if (agent.visibilityScope !== 'team_pool') {
      return NextResponse.json({ error: 'Pool claiming not enabled' }, { status: 403, headers: noStore() })
    }
    if (assignee && assignee !== agent.id) {
      return NextResponse.json({ error: 'Already claimed by another agent' }, { status: 409, headers: noStore() })
    }
  } else if (assignee !== agent.id) {
    return NextResponse.json(
      { error: 'You can only update loan callbacks assigned to you.' },
      { status: 403, headers: noStore() },
    )
  }

  try {
    const safePatch = parsed.data.patch
      ? Object.fromEntries(
          Object.entries(parsed.data.patch).filter(([k]) => k !== 'assigned_to'),
        )
      : {}
    const result = await mutateLead({
      supabase,
      leadId: parsedId.data,
      patch: {
        ...safePatch,
        ...(parsed.data.claim ? { assigned_to: agent.id } : {}),
      },
      activity: parsed.data.activity,
      actor: { id: agent.id, name: agent.name },
    })
    return NextResponse.json(result, { headers: noStore() })
  } catch (err) {
    if (err instanceof LeadConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    if (err instanceof LeadTransitionError) {
      return NextResponse.json({ error: err.message }, { status: 400, headers: noStore() })
    }
    logger.error('[agent/loan/callbacks/:id] error:', { detail: err })
    return NextResponse.json({ error: 'Update failed' }, { status: 500, headers: noStore() })
  }
}
