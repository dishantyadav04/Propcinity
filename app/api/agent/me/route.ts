import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { ACTIVE_STATUSES } from '@/lib/lead-crm'
import { OPEN_LOAN_APPLICATION_STATUSES } from '@/lib/loan-application-schema'

/**
 * GET /api/agent/me
 * Returns the authenticated agent's identity, permissions, pipeline funnel
 * breakdowns, and top urgent tasks for the CRM command center.
 */
export async function GET(request: NextRequest) {
  const agent = await requireAgentSession(request)
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const now = new Date().toISOString()
  const isPool = agent.visibilityScope === 'team_pool'

  let propertySummary: {
    active: number
    overdue: number
    uncontacted: number
    upcomingVisits: number
    unassignedPool: number
    won: number
    stageCounts: Record<string, number>
    urgentLeads: Array<{
      id: string
      name: string
      phone: string | null
      status: string
      intent_label: string | null
      intent_score: number | null
      next_follow_up_at: string | null
      first_contacted_at: string | null
      created_at: string
      site_visit_at: string | null
      project_name: string | null
    }>
  } | null = null

  if (agent.canAccessProperty) {
    const [assignedRowsRes, unassignedRes, wonRes] = await Promise.all([
      supabase
        .from('leads')
        .select(
          'id, name, phone, status, intent_label, intent_score, next_follow_up_at, first_contacted_at, created_at, site_visit_at, projects(name)',
        )
        .eq('lead_vertical', 'property')
        .eq('assigned_to', agent.id)
        .in('status', [...ACTIVE_STATUSES])
        .order('intent_score', { ascending: false, nullsFirst: false })
        .limit(200),
      isPool
        ? supabase
            .from('leads')
            .select('id', { count: 'exact', head: true })
            .eq('lead_vertical', 'property')
            .is('assigned_to', null)
            .in('status', [...ACTIVE_STATUSES])
        : Promise.resolve({ count: 0 }),
      supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('lead_vertical', 'property')
        .eq('assigned_to', agent.id)
        .eq('status', 'closed_won'),
    ])

    const rows = (assignedRowsRes.data ?? []) as Array<Record<string, unknown>>
    const stageCounts: Record<string, number> = {
      new: 0,
      contacted: 0,
      site_visit_scheduled: 0,
      site_visit_done: 0,
      qualified: 0,
      negotiating: 0,
    }
    let overdue = 0
    let uncontacted = 0
    let upcomingVisits = 0
    const nowMs = Date.now()

    for (const row of rows) {
      const st = String(row.status ?? 'new')
      if (st in stageCounts) stageCounts[st] += 1
      if (row.next_follow_up_at && new Date(String(row.next_follow_up_at)).getTime() < nowMs) {
        overdue += 1
      }
      if (!row.first_contacted_at) {
        uncontacted += 1
      }
      if (
        st === 'site_visit_scheduled' &&
        row.site_visit_at &&
        new Date(String(row.site_visit_at)).getTime() >= nowMs
      ) {
        upcomingVisits += 1
      }
    }

    // Prioritize overdue follow-ups, then uncontacted hot leads, then highest intent
    const sortedUrgent = [...rows]
      .sort((a, b) => {
        const aOverdue =
          a.next_follow_up_at && new Date(String(a.next_follow_up_at)).getTime() < nowMs ? 1 : 0
        const bOverdue =
          b.next_follow_up_at && new Date(String(b.next_follow_up_at)).getTime() < nowMs ? 1 : 0
        if (aOverdue !== bOverdue) return bOverdue - aOverdue
        const aUncontacted = !a.first_contacted_at ? 1 : 0
        const bUncontacted = !b.first_contacted_at ? 1 : 0
        if (aUncontacted !== bUncontacted) return bUncontacted - aUncontacted
        return Number(b.intent_score ?? 0) - Number(a.intent_score ?? 0)
      })
      .slice(0, 6)
      .map((row) => {
        const proj = row.projects as { name?: string } | null
        return {
          id: String(row.id),
          name: String(row.name ?? ''),
          phone: (row.phone as string | null) ?? null,
          status: String(row.status ?? 'new'),
          intent_label: (row.intent_label as string | null) ?? null,
          intent_score: typeof row.intent_score === 'number' ? row.intent_score : null,
          next_follow_up_at: (row.next_follow_up_at as string | null) ?? null,
          first_contacted_at: (row.first_contacted_at as string | null) ?? null,
          created_at: String(row.created_at ?? now),
          site_visit_at: (row.site_visit_at as string | null) ?? null,
          project_name: proj?.name ?? null,
        }
      })

    propertySummary = {
      active: rows.length,
      overdue,
      uncontacted,
      upcomingVisits,
      unassignedPool: unassignedRes.count ?? 0,
      won: wonRes.count ?? 0,
      stageCounts,
      urgentLeads: sortedUrgent,
    }
  }

  let loanSummary: {
    openApplications: number
    documentsPending: number
    sanctioned: number
    disbursed: number
    pipelineVolume: number
    activeCallbacks: number
    unassignedApplications: number
    unassignedCallbacks: number
    stageCounts: Record<string, { count: number; volume: number }>
    urgentApplications: Array<{
      id: string
      applicantName: string
      applicantPhone: string
      bankName: string
      amount: number
      status: string
      createdAt: string
      nextFollowUpAt: string | null
    }>
  } | null = null

  if (agent.canAccessLoan) {
    const [assignedAppsRes, activeCallbacksRes, unassignedAppsRes, unassignedCallbacksRes] =
      await Promise.all([
        supabase
          .from('loan_applications')
          .select('id, name, phone, amount, status, offer_snapshot, created_at, next_follow_up_at')
          .eq('assigned_to', agent.id)
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('lead_vertical', 'loan')
          .eq('assigned_to', agent.id)
          .in('status', [...ACTIVE_STATUSES]),
        isPool
          ? supabase
              .from('loan_applications')
              .select('id', { count: 'exact', head: true })
              .is('assigned_to', null)
              .in('status', [...OPEN_LOAN_APPLICATION_STATUSES])
          : Promise.resolve({ count: 0 }),
        isPool
          ? supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('lead_vertical', 'loan')
              .is('assigned_to', null)
              .in('status', [...ACTIVE_STATUSES])
          : Promise.resolve({ count: 0 }),
      ])

    const appRows = (assignedAppsRes.data ?? []) as Array<Record<string, unknown>>
    const stageCounts: Record<string, { count: number; volume: number }> = {
      submitted: { count: 0, volume: 0 },
      documents_pending: { count: 0, volume: 0 },
      under_review: { count: 0, volume: 0 },
      sanctioned: { count: 0, volume: 0 },
      disbursed: { count: 0, volume: 0 },
    }
    let openApplications = 0
    let pipelineVolume = 0

    for (const row of appRows) {
      const st = String(row.status ?? 'submitted')
      const amt = Number(row.amount ?? 0)
      if (st in stageCounts) {
        stageCounts[st].count += 1
        stageCounts[st].volume += amt
      }
      if ((OPEN_LOAN_APPLICATION_STATUSES as readonly string[]).includes(st)) {
        openApplications += 1
        pipelineVolume += amt
      }
    }

    const urgentApplications = appRows
      .filter((r) => (OPEN_LOAN_APPLICATION_STATUSES as readonly string[]).includes(String(r.status)))
      .slice(0, 6)
      .map((row) => {
        const snap = (row.offer_snapshot ?? {}) as { bankName?: string }
        return {
          id: String(row.id),
          applicantName: String(row.name ?? ''),
          applicantPhone: String(row.phone ?? ''),
          bankName: snap.bankName || 'Lender',
          amount: Number(row.amount ?? 0),
          status: String(row.status ?? 'submitted'),
          createdAt: String(row.created_at ?? now),
          nextFollowUpAt: (row.next_follow_up_at as string | null) ?? null,
        }
      })

    loanSummary = {
      openApplications,
      documentsPending: stageCounts.documents_pending.count,
      sanctioned: stageCounts.sanctioned.count,
      disbursed: stageCounts.disbursed.count,
      pipelineVolume,
      activeCallbacks: activeCallbacksRes.count ?? 0,
      unassignedApplications: unassignedAppsRes.count ?? 0,
      unassignedCallbacks: unassignedCallbacksRes.count ?? 0,
      stageCounts,
      urgentApplications,
    }
  }

  return NextResponse.json(
    {
      agent: {
        id: agent.id,
        name: agent.name,
        email: agent.email,
        phone: agent.phone,
        canAccessLoan: agent.canAccessLoan,
        canAccessProperty: agent.canAccessProperty,
        visibilityScope: agent.visibilityScope,
      },
      summary: {
        property: propertySummary,
        loan: loanSummary,
      },
    },
    { headers: noStore() },
  )
}
