import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { csvRow } from '@/lib/csv'
import { ACTIVE_STATUSES, CLOSED_STATUSES } from '@/lib/lead-crm'

const LEAD_SELECT = '*, projects(name, location, city), advisors(id, name)'
const CSV_MAX = 10_000
const CHUNK = 1000
const PAGE_SIZES = new Set([20, 50, 100])

type LeadSelectQuery = ReturnType<ReturnType<SupabaseClient['from']>['select']>

function dayBounds(now = new Date()) {
  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)
  return { start: start.toISOString(), end: end.toISOString() }
}

/**
 * Single filter contract for list, CSV and selected-row exports.
 * `status` overrides `scope` so a saved closed-status filter is not cancelled
 * by the default active scope.
 */
export function applyLeadFilters(query: LeadSelectQuery, searchParams: URLSearchParams): LeadSelectQuery {
  let next = query
  const now = new Date()

  const search = (searchParams.get('search') ?? '').replace(/[,()/]/g, '').trim()
  if (search) {
    const digits = search.replace(/\D/g, '')
    const parts = [
      `name.ilike.%${search}%`,
      `phone.ilike.%${search}%`,
      `email.ilike.%${search}%`,
      `booking_ref.ilike.%${search}%`,
    ]
    if (digits.length >= 3) parts.push(`phone_normalized.ilike.%${digits}%`)
    next = next.or(parts.join(','))
  }

  const status = searchParams.get('status') ?? ''
  if (status) {
    const statuses = status.split(',').map((value) => value.trim()).filter(Boolean)
    if (statuses.length > 0) next = next.in('status', statuses)
  } else {
    const scope = searchParams.get('scope') ?? 'active'
    if (scope === 'active') next = next.in('status', [...ACTIVE_STATUSES])
    if (scope === 'closed') next = next.in('status', [...CLOSED_STATUSES])
  }

  const intent = searchParams.get('intent') ?? ''
  if (intent) next = next.eq('intent_label', intent)

  const journey = searchParams.get('journey') ?? ''
  if (journey) next = next.eq('journey_stage', journey)

  const assigned = searchParams.get('assigned') ?? ''
  if (assigned === 'unassigned') next = next.is('assigned_to', null)
  else if (assigned) next = next.eq('assigned_to', assigned)

  const followUp = searchParams.get('followUp') ?? ''
  if (followUp === 'overdue') {
    next = next.not('next_follow_up_at', 'is', null).lt('next_follow_up_at', now.toISOString())
  } else if (followUp === 'today') {
    const { start, end } = dayBounds(now)
    next = next.gte('next_follow_up_at', start).lt('next_follow_up_at', end)
  } else if (followUp === 'due') {
    // Overdue plus everything due before the end of today.
    const { end } = dayBounds(now)
    next = next.not('next_follow_up_at', 'is', null).lt('next_follow_up_at', end)
  } else if (followUp === 'week') {
    const week = new Date(now)
    week.setUTCDate(week.getUTCDate() + 7)
    next = next.gte('next_follow_up_at', now.toISOString()).lte('next_follow_up_at', week.toISOString())
  } else if (followUp === 'none') {
    next = next.is('next_follow_up_at', null)
  }

  if (searchParams.get('uncontacted') === '1') {
    next = next.is('first_contacted_at', null)
  }

  const project = searchParams.get('project') ?? ''
  if (project) next = next.eq('project_id', project)

  const city = searchParams.get('city') ?? ''
  if (city) next = next.eq('city', city)

  const from = searchParams.get('from') ?? ''
  if (from) next = next.gte('created_at', from)

  const to = searchParams.get('to') ?? ''
  if (to) next = next.lte('created_at', to)

  const user = searchParams.get('user') ?? ''
  if (user) next = next.eq('user_id', user)

  const ids = searchParams.get('ids') ?? ''
  if (ids) {
    const parsed = ids.split(',').map((id) => id.trim()).filter(Boolean)
    if (parsed.length > 0) next = next.in('id', parsed)
  }

  return next
}

function applyLeadSort(query: LeadSelectQuery, sort: string): LeadSelectQuery {
  switch (sort) {
    case 'newest':
      return query.order('created_at', { ascending: false })
    case 'oldest':
      return query.order('created_at', { ascending: true })
    case 'score':
      return query.order('intent_score', { ascending: false, nullsFirst: false })
    case 'follow_up':
      return query.order('next_follow_up_at', { ascending: true, nullsFirst: false })
    case 'last_contacted':
      return query.order('last_contacted_at', { ascending: false, nullsFirst: false })
    case 'priority':
    default:
      // Active scopes are already filtered, so intent score is the strongest
      // signal for what the team should work next.
      return query
        .order('intent_score', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: true })
  }
}

const CSV_HEADERS = [
  'booking_ref', 'name', 'phone', 'email', 'project', 'location', 'status',
  'intent_label', 'intent_score', 'assigned_to', 'last_contacted_at',
  'next_follow_up_at', 'timeline', 'budget_ready', 'finance_type',
  'purpose', 'city', 'bhk_types', 'budget_min', 'budget_max', 'sub_locations',
  'property_type', 'preferences', 'journey_stage', 'trigger_source', 'created_at',
]

function csvRows(rows: Record<string, unknown>[]): string {
  const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : [])
  return [
    csvRow(CSV_HEADERS),
    ...rows.map((lead) => {
      const project = (lead.projects ?? {}) as Record<string, unknown>
      const intent = (lead.user_intents ?? {}) as Record<string, unknown>
      const advisor = (lead.advisors ?? {}) as Record<string, unknown>
      return csvRow([
        lead.booking_ref ?? '',
        lead.name ?? '',
        lead.phone ?? '',
        lead.email ?? '',
        project.name ?? '',
        project.location ?? '',
        lead.status ?? '',
        lead.intent_label ?? '',
        lead.intent_score ?? '',
        advisor.name ?? '',
        lead.last_contacted_at ?? '',
        lead.next_follow_up_at ?? '',
        lead.timeline ?? '',
        lead.budget_ready ?? '',
        lead.finance_type ?? '',
        lead.purpose ?? '',
        project.city ?? lead.city ?? '',
        list(lead.bhk_types ?? intent.bhk_types).join('; '),
        lead.budget_min ?? intent.budget_min ?? '',
        lead.budget_max ?? intent.budget_max ?? '',
        list(lead.sub_locations ?? intent.sub_locations).join('; '),
        list(lead.property_type ?? intent.property_type).join('; '),
        list(lead.preferences ?? intent.preferences).join('; '),
        lead.journey_stage ?? '',
        lead.trigger_source ?? '',
        lead.created_at ?? '',
      ])
    }),
  ].join('\n')
}

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const requestedSize = parseInt(searchParams.get('pageSize') || '20', 10)
  const pageSize = PAGE_SIZES.has(requestedSize) ? requestedSize : 20
  const offset = (page - 1) * pageSize
  const isCsv = searchParams.get('format') === 'csv'

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const buildQuery = () => applyLeadFilters(
    supabase.from('leads').select(LEAD_SELECT, { count: 'exact' }),
    searchParams,
  )

  if (isCsv) {
    const rows: Record<string, unknown>[] = []
    for (let from = 0; from < CSV_MAX; from += CHUNK) {
      const { data, error } = await applyLeadSort(buildQuery(), searchParams.get('sort') ?? 'priority')
        .range(from, from + CHUNK - 1)
      if (error) {
        console.error('[admin/leads] CSV query error:', error)
        return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
      }
      rows.push(...((data ?? []) as Record<string, unknown>[]))
      if (!data || data.length < CHUNK) break
    }

    return new NextResponse(csvRows(rows), {
      headers: {
        ...noStore(),
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="propcinity-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    })
  }

  const { data, count, error } = await applyLeadSort(buildQuery(), searchParams.get('sort') ?? 'priority')
    .range(offset, offset + pageSize - 1)

  if (error) {
    console.error('[admin/leads] DB error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  return NextResponse.json(
    { leads: data ?? [], total: count ?? 0, page, pageSize },
    { headers: noStore() },
  )
}
