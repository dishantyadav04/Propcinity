import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { csvRow } from '@/lib/csv'

const LEAD_SELECT = '*, projects(name, location, city)'
const CSV_MAX = 10_000
const CHUNK = 1000

const patchSchema = z.object({
  status: z.enum([
    'new',
    'contacted',
    'site_visit_scheduled',
    'site_visit_done',
    'qualified',
    'negotiating',
    'closed_won',
    'closed_lost',
    'rejected',
  ]),
})

type LeadSelectQuery = ReturnType<ReturnType<SupabaseClient['from']>['select']>

/**
 * Every list, CSV, count and bulk query goes through this helper so a filter
 * can never be added to one path and forgotten in another.
 */
export function applyLeadFilters(query: LeadSelectQuery, searchParams: URLSearchParams): LeadSelectQuery {
  let next = query

  const search = (searchParams.get('search') ?? '').replace(/[,()/]/g, '').trim()
  if (search) {
    next = next.or(`name.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%`)
  }

  const status = searchParams.get('status') ?? ''
  if (status) {
    const statuses = status.split(',').map(s => s.trim()).filter(Boolean)
    if (statuses.length > 0) next = next.in('status', statuses)
  }

  const intent = searchParams.get('intent') ?? ''
  if (intent) next = next.eq('intent_label', intent)

  const journey = searchParams.get('journey') ?? ''
  if (journey) next = next.eq('journey_stage', journey)

  const ids = searchParams.get('ids') ?? ''
  if (ids) {
    const parsed = ids.split(',').map(id => id.trim()).filter(Boolean)
    if (parsed.length > 0) next = next.in('id', parsed)
  }

  return next
}

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const limit = 20
  const offset = (page - 1) * limit
  const isCsv = searchParams.get('format') === 'csv'

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const buildQuery = () => applyLeadFilters(
    supabase.from('leads').select(LEAD_SELECT, { count: 'exact' }),
    searchParams
  )

  if (isCsv) {
    const rows: Record<string, unknown>[] = []
    for (let from = 0; from < CSV_MAX; from += CHUNK) {
      const { data, error } = await buildQuery().range(from, from + CHUNK - 1)
      if (error) {
        console.error('[admin/leads] CSV query error:', error)
        return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
      }
      rows.push(...((data ?? []) as Record<string, unknown>[]))
      if (!data || data.length < CHUNK) break
    }

    const headers = [
      'booking_ref', 'name', 'phone', 'email', 'project', 'location', 'status',
      'intent_label', 'intent_score', 'timeline', 'budget_ready', 'finance_type',
      'purpose', 'city', 'bhk_types', 'budget_min', 'budget_max', 'sub_locations',
      'property_type', 'preferences', 'journey_stage', 'trigger_source', 'created_at',
    ]

    const csv = [
      csvRow(headers),
      ...rows.map((l) => {
        const project = (l.projects ?? {}) as Record<string, unknown>
        const intent = (l.user_intents ?? {}) as Record<string, unknown>
        const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : [])
        return csvRow([
          l.booking_ref ?? '',
          l.name ?? '',
          l.phone ?? '',
          l.email ?? '',
          project.name ?? '',
          project.location ?? '',
          l.status ?? '',
          l.intent_label ?? '',
          l.intent_score ?? '',
          l.timeline ?? '',
          l.budget_ready ?? '',
          l.finance_type ?? '',
          l.purpose ?? '',
          project.city ?? l.city ?? '',
          list(l.bhk_types ?? intent.bhk_types).join('; '),
          l.budget_min ?? intent.budget_min ?? '',
          l.budget_max ?? intent.budget_max ?? '',
          list(l.sub_locations ?? intent.sub_locations).join('; '),
          list(l.property_type ?? intent.property_type).join('; '),
          list(l.preferences ?? intent.preferences).join('; '),
          l.journey_stage ?? '',
          l.trigger_source ?? '',
          l.created_at ?? '',
        ])
      }),
    ].join('\n')

    return new NextResponse(csv, {
      headers: {
        ...noStore(),
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="propcinity-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    })
  }

  const { data, count, error } = await buildQuery()
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('[admin/leads] DB error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  return NextResponse.json(
    { leads: data ?? [], total: count ?? 0, page, limit },
    { headers: noStore() }
  )
}

/** Legacy alias kept until the Phase 3 client migration lands. */
export async function PATCH(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid status value' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })
  const { data, error } = await supabase
    .from('leads')
    .update({ status: parsed.data.status })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('[admin/leads] DB error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
  return NextResponse.json({ lead: data })
}
