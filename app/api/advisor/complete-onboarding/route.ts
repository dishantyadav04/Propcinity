import { NextResponse } from 'next/server'
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

export async function POST() {
  const supabase = await createServerSupabaseClient()
  const admin = createAdminSupabaseClient()
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Config error' }, { status: 500 })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.app_metadata?.role !== 'advisor') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const { data, error } = await admin
    .from('advisors')
    .update({ onboarded_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .select('id, name, onboarded_at')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Could not finalize onboarding' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ advisor: data }, { headers: noStore() })
}
