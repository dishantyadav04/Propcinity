import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { adminGetProjectAnalytics } from '@/services/projects'
import { logger } from '@/lib/logger'

const querySchema = z.object({
  id: z.string().uuid(),
  days: z.preprocess(
    (value) => (value === null || value === undefined || value === '' ? 30 : value),
    z.coerce.number().int().min(1).max(90),
  ),
})

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, context: RouteContext) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  const parsed = querySchema.safeParse({
    id,
    days: new URL(request.url).searchParams.get('days'),
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid analytics request' }, { status: 400 })
  }

  try {
    const analytics = await adminGetProjectAnalytics(parsed.data.id, parsed.data.days)
    return NextResponse.json(analytics, { headers: noStore() })
  } catch (error) {
    logger.error('[admin/projects/:id/analytics] error:', { detail: error })
    return NextResponse.json(
      { error: 'Database operation failed' },
      { status: 500, headers: noStore() },
    )
  }
}
