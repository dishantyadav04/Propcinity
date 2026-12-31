import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { logAdminAction } from '@/lib/admin-audit-server'
import { invalidateProject } from '@/lib/cache-invalidation'
import { adminCloneProject } from '@/services/projects'
import { logger } from '@/lib/logger'

const idSchema = z.string().uuid()

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  try {
    const clone = await adminCloneProject(id)
    await invalidateProject(clone.slug)
    await logAdminAction(request, {
      action: 'project.created',
      entityType: 'project',
      entityId: clone.id,
      summary: `Cloned project ${clone.slug}`,
      meta: { slug: clone.slug, clonedFrom: id },
    })
    return NextResponse.json({ success: true, id: clone.id, slug: clone.slug })
  } catch (err) {
    logger.error('[POST /api/admin/projects/[id]/clone]', { detail: err })
    if (err instanceof Error && err.message === 'Project not found') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Clone failed' }, { status: 500 })
  }
}
