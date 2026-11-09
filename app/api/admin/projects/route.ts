import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { projectSchema, flattenZodError } from '@/lib/project-schema'
import { invalidateCache } from '@/lib/server-cache'
import { projectCacheKeys } from '@/lib/cache-keys'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import {
  adminCreateProject,
  adminDeleteProject,
  adminGetAllProjects,
  adminTogglePublished,
  adminUpdateProject,
  getProjectSlugById,
} from '@/services/projects'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

/** Bust every cache layer touched by a project create/update/delete/publish. */
async function invalidateProject(slug?: string) {
  await Promise.all(projectCacheKeys(slug).map(invalidateCache))
  // Static /projects/[slug] page + the /explore listing page.
  if (slug) revalidatePath(`/projects/${slug}`)
  revalidatePath('/explore')
  revalidatePath('/sitemap.xml')
}

const idSchema = z.object({
  id: z.string().uuid(),
})

const publishSchema = z.object({
  isPublished: z.boolean(),
})

export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10) || 50))
  const location = searchParams.get('location') ?? undefined

  const result = await adminGetAllProjects(page, limit, location)
  return NextResponse.json(result, { headers: noStore() })
}

export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const body = await request.json().catch(() => null)
  const parsed = projectSchema.safeParse(body)
  if (!parsed.success) {
    const { fieldErrors, formErrors } = flattenZodError(parsed.error)
    console.warn('[admin/projects] Validation failed:', JSON.stringify(parsed.error.flatten()))
    return NextResponse.json(
      {
        error: 'Invalid project payload',
        fieldErrors,
        formErrors,
      },
      { status: 400 }
    )
  }

  try {
    const id = await adminCreateProject(parsed.data)
    await invalidateProject(parsed.data.slug)
    await logAdminAction(request, {
      action: 'project.created',
      entityType: 'project',
      entityId: id,
      summary: `Created project ${parsed.data.name}`,
      meta: { slug: parsed.data.slug, city: parsed.data.city ?? null },
    })
    return NextResponse.json({ success: true, id })
  } catch (err) {
    console.error('[admin/projects] Create error:', err)
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const idParsed = idSchema.safeParse({
    id: new URL(request.url).searchParams.get('id'),
  })
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = projectSchema.safeParse(body)
  if (!parsed.success) {
    const { fieldErrors, formErrors } = flattenZodError(parsed.error)
    console.warn('[admin/projects] Validation failed:', JSON.stringify(parsed.error.flatten()))
    return NextResponse.json(
      {
        error: 'Invalid project payload',
        fieldErrors,
        formErrors,
      },
      { status: 400 }
    )
  }

  try {
    // Read the slug BEFORE the update so we can bust the old URL's caches if it changes.
    const oldSlug = await getProjectSlugById(idParsed.data.id)
    await adminUpdateProject(idParsed.data.id, parsed.data)
    await invalidateProject(parsed.data.slug)
    if (oldSlug && oldSlug !== parsed.data.slug) await invalidateProject(oldSlug)
    await logAdminAction(request, {
      action: 'project.updated',
      entityType: 'project',
      entityId: idParsed.data.id,
      summary: `Updated project ${parsed.data.name}`,
      meta: { slug: parsed.data.slug },
    })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[PUT /api/admin/projects]', err)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const parsed = idSchema.safeParse({
    id: new URL(request.url).searchParams.get('id'),
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  const slug = await getProjectSlugById(parsed.data.id)
  try {
    await adminDeleteProject(parsed.data.id)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Delete failed'
    console.error('[DELETE /api/admin/projects]', err)
    if (message.startsWith('Cannot delete')) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
  await invalidateProject(slug ?? undefined)
  await logAdminAction(request, {
    action: 'project.deleted',
    entityType: 'project',
    entityId: parsed.data.id,
    summary: `Deleted project ${slug ?? parsed.data.id}`,
    meta: { slug: slug ?? null },
  })
  return NextResponse.json({ success: true })
}

export async function PATCH(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const idParsed = idSchema.safeParse({
    id: new URL(request.url).searchParams.get('id'),
  })
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = publishSchema.safeParse(body)
  if (!parsed.success) {
    const { fieldErrors, formErrors } = flattenZodError(parsed.error)
    return NextResponse.json(
      {
        error: 'Invalid publish payload',
        fieldErrors,
        formErrors,
      },
      { status: 400 }
    )
  }

  const slug = await getProjectSlugById(idParsed.data.id)
  try {
    await adminTogglePublished(idParsed.data.id, parsed.data.isPublished)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Toggle failed'
    console.error('[PATCH /api/admin/projects]', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
  await invalidateProject(slug ?? undefined)
  await logAdminAction(request, {
    action: parsed.data.isPublished ? 'project.published' : 'project.unpublished',
    entityType: 'project',
    entityId: idParsed.data.id,
    summary: `${parsed.data.isPublished ? 'Published' : 'Unpublished'} project ${slug ?? idParsed.data.id}`,
    meta: { isPublished: parsed.data.isPublished },
  })
  return NextResponse.json({ success: true, isPublished: parsed.data.isPublished })
}
