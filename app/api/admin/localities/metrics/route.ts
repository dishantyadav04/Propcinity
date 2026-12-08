import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { localityMetricUpsertSchema, isIndicatorStale } from '@/lib/locality-scoring'

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const localityId = new URL(req.url).searchParams.get('locality_id')

  let metricsQuery = supabase
    .from('locality_metrics')
    .select('*, localities(id, name)')
    .order('updated_at', { ascending: true })
  if (localityId) {
    metricsQuery = metricsQuery.eq('locality_id', localityId)
  }

  const [{ data: metrics, error: metricsErr }, { data: staleReports, error: staleErr }] =
    await Promise.all([
      metricsQuery,
      supabase
        .from('locality_stale_reports')
        .select('*')
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(50),
    ])

  if (metricsErr || staleErr) {
    console.error('[admin/localities/metrics] query error:', metricsErr?.code, staleErr?.code)
    return NextResponse.json({ metrics: [], staleReports: [] }, { headers: noStore() })
  }

  const enriched = (metrics ?? []).map((m) => ({
    ...m,
    is_stale: isIndicatorStale(String(m.updated_at), Number(m.stale_after_days ?? 90)),
  }))

  return NextResponse.json(
    { metrics: enriched, staleReports: staleReports ?? [] },
    { headers: noStore() },
  )
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = localityMetricUpsertSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Every locality indicator requires score (0-100), source, and updated_at.' },
      { status: 400 },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data, error } = await supabase
    .from('locality_metrics')
    .upsert(parsed.data, { onConflict: 'locality_id,indicator_key' })
    .select('*')
    .single()

  if (error) {
    console.error('[admin/localities/metrics] upsert error:', error.code)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  await logAdminAction(req, {
    action: 'locality.metric_updated',
    entityType: 'locality',
    entityId: parsed.data.locality_id,
    summary: `Updated ${parsed.data.indicator_key} metric (source: ${parsed.data.source})`,
    meta: { indicator_key: parsed.data.indicator_key, score: parsed.data.score },
  })

  return NextResponse.json({ metric: data }, { status: 201, headers: noStore() })
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const reportId = typeof body?.report_id === 'string' ? body.report_id : null
  if (!reportId) {
    return NextResponse.json({ error: 'report_id is required' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { error } = await supabase
    .from('locality_stale_reports')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', reportId)

  if (error) {
    return NextResponse.json({ error: 'Could not resolve report' }, { status: 500 })
  }

  await logAdminAction(req, {
    action: 'locality.stale_report_resolved',
    entityType: 'locality',
    entityId: reportId,
    summary: 'Resolved advisor stale locality data report',
  })

  return NextResponse.json({ resolved: true }, { headers: noStore() })
}
