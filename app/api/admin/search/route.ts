import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { sanitizePostgrestSearch } from '@/lib/postgrest-sanitize'

const querySchema = z.string().trim().min(2).max(60)

type LeadResult = {
  id: string
  name: string
  phone: string | null
  email: string | null
  booking_ref: string | null
  intent_label: string | null
  status: string | null
}

type ProjectResult = { id: string; name: string; slug: string; city: string | null }
type BuilderResult = { id: string; name: string }

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = querySchema.safeParse(new URL(req.url).searchParams.get('q') ?? '')
  if (!parsed.success) {
    return NextResponse.json({ leads: [], projects: [], builders: [] }, { headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const term = sanitizePostgrestSearch(parsed.data, 60)
  if (!term) {
    return NextResponse.json({ leads: [], projects: [], builders: [] }, { headers: noStore() })
  }
  const digits = parsed.data.replace(/\D/g, '')
  const last10 = digits.slice(-10)

  const leadQuery = supabase
    .from('leads')
    .select('id, name, phone, email, booking_ref, intent_label, status')
    .or(`name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%,booking_ref.ilike.%${term}%`)
    .order('created_at', { ascending: false })
    .limit(5)

  const [leadRes, projectRes, builderRes] = await Promise.all([
    leadQuery,
    supabase
      .from('projects')
      .select('id, name, slug, city')
      .ilike('name', `%${term}%`)
      .order('name', { ascending: true })
      .limit(5),
    supabase
      .from('builders')
      .select('id, name')
      .ilike('name', `%${term}%`)
      .order('name', { ascending: true })
      .limit(5),
  ])

  let leads = (leadRes.data ?? []) as LeadResult[]

  // Phone lookup by the normalised last 10 digits. The column is added by the
  // lead-CRM migration; ignore the error on deployments that have not run it.
  if (last10.length === 10) {
    const { data } = await supabase
      .from('leads')
      .select('id, name, phone, email, booking_ref, intent_label, status')
      .eq('phone_normalized', last10)
      .limit(5)
    if (data) {
      const seen = new Set(leads.map((lead) => lead.id))
      leads = [...leads, ...(data as LeadResult[]).filter((lead) => !seen.has(lead.id))].slice(0, 5)
    }
  }

  return NextResponse.json({
    leads,
    projects: (projectRes.data ?? []) as ProjectResult[],
    builders: (builderRes.data ?? []) as BuilderResult[],
  }, { headers: noStore() })
}
