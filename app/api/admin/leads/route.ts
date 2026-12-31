import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { csvRow } from '@/lib/csv'
import { applyLeadFilters, applyLeadSort } from '@/lib/lead-filters'
import { logger } from '@/lib/logger'

const LEAD_SELECT = '*, projects(name, location, city), advisors(id, name), loan_products(id, product_type, banks(name))'
const CSV_MAX = 10_000
const CHUNK = 1000
const PAGE_SIZES = new Set([20, 50, 100])

const CSV_HEADERS = [
  'booking_ref', 'name', 'phone', 'email', 'project', 'location', 'status',
  'intent_label', 'intent_score', 'assigned_to', 'last_contacted_at',
  'next_follow_up_at', 'timeline', 'budget_ready', 'finance_type',
  'purpose', 'city', 'bhk_types', 'budget_min', 'budget_max', 'sub_locations',
  'property_type', 'preferences', 'journey_stage', 'trigger_source',
  'requested_loan_amount', 'bank_name', 'created_at',
]

function csvRows(rows: Record<string, unknown>[]): string {
  const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : [])
  return [
    csvRow(CSV_HEADERS),
    ...rows.map((lead) => {
      const project = (lead.projects ?? {}) as Record<string, unknown>
      const intent = (lead.user_intents ?? {}) as Record<string, unknown>
      const advisor = (lead.advisors ?? {}) as Record<string, unknown>
      const loanProduct = (lead.loan_products ?? {}) as { banks?: { name?: string } | null }
      const bankName = loanProduct?.banks?.name ?? lead.chosen_bank ?? ''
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
        lead.requested_loan_amount ?? '',
        bankName,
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
        logger.error('[admin/leads] CSV query error:', { details: [error.code, error.message, error.details] })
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
    logger.error('[admin/leads] DB error:', { details: [error.code, error.message, error.details] })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  return NextResponse.json(
    { leads: data ?? [], total: count ?? 0, page, pageSize },
    { headers: noStore() },
  )
}
