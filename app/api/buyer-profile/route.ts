import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { buyerProfileLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { buyerProfileSchema, evaluateBudgetReadiness } from '@/lib/decision-profile'

export async function GET() {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

  const { data, error } = await supabase
    .from('buyer_profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) {
    console.error('[api/buyer-profile] GET failed:', error.code)
    return NextResponse.json({ error: 'Could not load profile' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ profile: data ?? null }, { headers: noStore() })
}

export async function PUT(req: NextRequest) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

  const rate = await checkRateLimit(buyerProfileLimiter, `${user.id}:${getClientIp(req)}`)
  if (rate.limited) {
    return NextResponse.json(
      { error: 'Too many requests', retryAfter: rate.retryAfter },
      { status: 429, headers: noStore() },
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = buyerProfileSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid profile data' }, { status: 400, headers: noStore() })
  }

  const p = parsed.data
  const readiness = evaluateBudgetReadiness(p)

  const { data, error } = await supabase
    .from('buyer_profiles')
    .upsert(
      {
        user_id: user.id,
        goal: p.goal,
        property_type: p.property_type,
        city: p.city,
        payment_mode: p.payment_mode,
        budget_min: p.budget_min,
        budget_max: p.budget_max,
        monthly_income: p.monthly_income ?? null,
        existing_emis: p.existing_emis,
        down_payment: p.down_payment ?? null,
        family_needs: p.family_needs,
        work_location: p.work_location ?? null,
        family_location: p.family_location ?? null,
        preferred_localities: p.preferred_localities,
        readiness_band: readiness.readiness,
        current_step: p.current_step,
        completed_at: p.completed ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .single()

  if (error) {
    console.error('[api/buyer-profile] PUT failed:', error.code)
    return NextResponse.json({ error: 'Could not save profile' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ profile: data, readiness }, { headers: noStore() })
}
