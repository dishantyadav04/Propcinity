import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdvisorSession } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

const staleSchema = z.object({
  locality_id: z.string().uuid().nullable().optional(),
  locality_name: z.string().trim().min(2).max(120),
  indicator_key: z.string().trim().max(60).nullable().optional(),
  note: z.string().trim().min(3).max(1000),
})

export async function POST(req: NextRequest) {
  const session = await getAdvisorSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const body = await req.json().catch(() => null)
  const parsed = staleSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid stale-data flag' }, { status: 400, headers: noStore() })
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data, error } = await supabase
    .from('locality_stale_reports')
    .insert({
      locality_id: parsed.data.locality_id ?? null,
      locality_name: parsed.data.locality_name,
      indicator_key: parsed.data.indicator_key ?? null,
      reported_by_advisor_id: session.advisorId,
      note: parsed.data.note,
    })
    .select('*')
    .single()

  if (error) {
    console.error('[advisor/locality-stale] insert failed:', error.code)
    return NextResponse.json({ error: 'Could not flag stale data' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ report: data }, { status: 201, headers: noStore() })
}
