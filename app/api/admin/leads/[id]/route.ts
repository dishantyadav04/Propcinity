import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { getActor, leadPatchSchema, mutateLead, LeadConflictError, LeadTransitionError } from '@/lib/lead-crm'
import { auditLeadName, logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { logger } from '@/lib/logger'

const LEAD_SELECT = '*, projects(name, location, city), advisors(id, name), loan_products(id, product_type, banks(name))'
const UUID = z.string().uuid()

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, context: RouteContext) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  if (!UUID.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: lead, error } = await supabase
    .from('leads')
    .select(LEAD_SELECT)
    .eq('id', id)
    .maybeSingle()

  if (error) {
    logger.error('[admin/leads/:id] lead query error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
  if (!lead) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const [{ data: activities, error: activityError }, relatedResult] = await Promise.all([
    supabase
      .from('lead_activities')
      .select('*')
      .eq('lead_id', id)
      .order('created_at', { ascending: false })
      .limit(100),
    lead.phone_normalized
      ? supabase
          .from('leads')
          .select(LEAD_SELECT)
          .eq('phone_normalized', String(lead.phone_normalized))
          .neq('id', id)
          .order('created_at', { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (activityError) {
    logger.error('[admin/leads/:id] activity query error:', { detail: activityError })
  }
  if (relatedResult.error) {
    logger.error('[admin/leads/:id] related query error:', { detail: relatedResult.error })
  }

  return NextResponse.json(
    {
      lead,
      activities: activities ?? [],
      related: relatedResult.data ?? [],
    },
    { headers: noStore() },
  )
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  if (!UUID.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const parsed = leadPatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid lead update' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  try {
    const actor = await getActor(req, supabase)
    const { data: before } = await supabase
      .from('leads')
      .select('*')
      .eq('id', id)
      .maybeSingle()
    const result = await mutateLead({
      supabase,
      leadId: id,
      patch: parsed.data,
      actor,
    })

    const changed = Object.keys(parsed.data)
    await logAdminAction(req, {
      action: 'lead.updated',
      entityType: 'lead',
      entityId: id,
      summary: `Updated ${auditLeadName(result.lead)}${changed.length > 0 ? ` (${changed.join(', ')})` : ''}`,
      meta: { changed, patch: parsed.data },
      diff: shallowDiff(
        before
          ? Object.fromEntries(changed.map((key) => [key, (before as Record<string, unknown>)[key]]))
          : null,
        parsed.data as Record<string, unknown>,
      ),
    }, actor)

    return NextResponse.json(result, { headers: noStore() })
  } catch (error) {
    if (error instanceof LeadConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof LeadTransitionError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    logger.error('[admin/leads/:id] update error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
