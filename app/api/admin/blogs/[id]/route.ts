import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { blogSchema } from '@/lib/blog-schema'
import {
  adminGetBlogById,
  adminUpdateBlog,
  adminDeleteBlog,
  adminToggleBlogStatus,
} from '@/services/blogs'
import { invalidateCache } from '@/lib/server-cache'
import { blogCacheKeys } from '@/lib/cache-keys'
import { Blog } from '@/types/blog'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

const statusSchema = z.object({
  status: z.enum(['draft', 'published', 'scheduled']),
})

async function invalidateBlog(slug?: string) {
  await Promise.all(blogCacheKeys(slug ?? '').map(invalidateCache))
  if (slug) revalidatePath(`/blogs/${slug}`)
  revalidatePath('/blogs')
  revalidatePath('/sitemap.xml')
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const blog = await adminGetBlogById(id)
  if (!blog) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({ blog })
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = blogSchema.safeParse(body)
  if (!parsed.success) {
    logger.warn('[admin/blogs] Validation failed:', { detail: JSON.stringify(parsed.error.flatten()) })
    return NextResponse.json({ error: 'Invalid blog payload' }, { status: 400 })
  }

  try {
    const before = await adminGetBlogById(id)
    await adminUpdateBlog(id, parsed.data)
    await invalidateBlog(parsed.data.slug)
    await logAdminAction(request, {
      action: 'blog.updated',
      entityType: 'blog',
      entityId: id,
      summary: `Updated blog ${parsed.data.title}`,
      meta: { slug: parsed.data.slug },
      diff: shallowDiff(
        before
          ? Object.fromEntries(
              Object.keys(parsed.data).map((key) => [
                key,
                (before as unknown as Record<string, unknown>)[key],
              ]),
            )
          : null,
        parsed.data as Record<string, unknown>,
      ),
    })
    return NextResponse.json({ success: true })
  } catch (err) {
    logger.error('[admin/blogs] Update error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const existing = await adminGetBlogById(id)
  await adminDeleteBlog(id)
  await invalidateBlog(existing?.slug)
  await logAdminAction(request, {
    action: 'blog.deleted',
    entityType: 'blog',
    entityId: id,
    summary: `Deleted blog ${existing?.title ?? id}`,
    meta: { slug: existing?.slug ?? null },
    diff: shallowDiff(
      {
        title: existing?.title ?? null,
        slug: existing?.slug ?? null,
        status: existing?.status ?? null,
      },
      null,
    ),
  })
  return NextResponse.json({ success: true })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const parsed = statusSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid status payload' }, { status: 400 })
  }

  try {
    const existing = await adminGetBlogById(id)
    await adminToggleBlogStatus(id, parsed.data.status as Blog['status'])
    await invalidateBlog(existing?.slug)
    await logAdminAction(request, {
      action: 'blog.status_changed',
      entityType: 'blog',
      entityId: id,
      summary: `Changed blog status to ${parsed.data.status} for ${existing?.title ?? 'a blog'}`,
      meta: { status: parsed.data.status, slug: existing?.slug ?? null },
      diff: shallowDiff(
        { status: existing?.status ?? null },
        { status: parsed.data.status },
      ),
    })
    return NextResponse.json({ success: true, status: parsed.data.status })
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Set a future schedule')) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    logger.error('[admin/blogs] Toggle status error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
