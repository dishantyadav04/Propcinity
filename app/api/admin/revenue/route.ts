import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { adminGetRevenue } from '@/services/revenue'

const isoDate = z.string().datetime({ offset: true })

const querySchema = z
  .object({
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .refine(
    (data) => !data.from || !data.to || new Date(data.from).getTime() <= new Date(data.to).getTime(),
    { message: 'The start date must be before the end date', path: ['from'] },
  )

export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const searchParams = new URL(request.url).searchParams
  const parsed = querySchema.safeParse({
    from: searchParams.get('from') || undefined,
    to: searchParams.get('to') || undefined,
  })
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid revenue filters' },
      { status: 400 },
    )
  }

  try {
    const revenue = await adminGetRevenue(parsed.data)
    return NextResponse.json(revenue, { headers: noStore() })
  } catch (error) {
    console.error('[admin/revenue] error:', error)
    return NextResponse.json(
      { error: 'Database operation failed' },
      { status: 500, headers: noStore() },
    )
  }
}
