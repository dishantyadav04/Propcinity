import { cache } from 'react'
import { createAdminSupabaseClient, createStaticSupabaseClient } from '@/lib/supabase-server'
import { cached } from '@/lib/server-cache'
import { Blog, BlogFaqItem } from '@/types/blog'
import { BlogInput } from '@/lib/blog-schema'
import { cleanupRemovedR2Files, deleteFromR2 } from '@/lib/r2'
import sanitizeHtml from 'sanitize-html'
import { SANITIZE_CONFIG } from '@/lib/sanitize'
import { resolveBlogDates } from '@/lib/blog-dates'
import { logger } from '@/lib/logger'

type SupabaseBlogRow = {
  id: string
  slug: string
  title: string
  excerpt: string | null
  content_html: string
  content_json: unknown
  cover_image: string | null
  cover_image_alt: string | null
  author_name: string
  author_avatar: string | null
  category: string | null
  tags: string[] | null
  status: string
  published_at: string | null
  scheduled_at: string | null
  reading_time_minutes: number | null
  meta_title: string | null
  meta_description: string | null
  canonical_url: string | null
  og_image: string | null
  faq_jsonld: unknown
  keywords: string[] | null
  view_count: number
  created_at: string
  updated_at: string
}

// faq_jsonld is a free-form JSONB column. Old/hand-edited rows can hold a string,
// an object, null, or items with missing fields — any of which used to crash the
// blog page (`.map is not a function`). Always hand the page a clean array or undefined.
function normalizeFaq(raw: unknown): BlogFaqItem[] | undefined {
  let value: unknown = raw
  if (typeof value === 'string') {
    try { value = JSON.parse(value) } catch { return undefined }
  }
  if (!Array.isArray(value)) return undefined
  const items = value.filter(
    (i): i is BlogFaqItem =>
      !!i &&
      typeof (i as BlogFaqItem).question === 'string' &&
      typeof (i as BlogFaqItem).answer === 'string' &&
      (i as BlogFaqItem).question.trim() !== '' &&
      (i as BlogFaqItem).answer.trim() !== ''
  )
  return items.length > 0 ? items : undefined
}

function mapBlogRow(row: SupabaseBlogRow): Blog {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt ?? undefined,
    contentHtml: sanitizeHtml(row.content_html || '', SANITIZE_CONFIG),
    contentJson: row.content_json ?? undefined,
    coverImage: row.cover_image ?? undefined,
    coverImageAlt: row.cover_image_alt ?? undefined,
    authorName: row.author_name || 'Propcinity Team',
    authorAvatar: row.author_avatar ?? undefined,
    category: row.category ?? undefined,
    tags: row.tags || [],
    status: row.status as Blog['status'],
    publishedAt: row.published_at ?? undefined,
    scheduledAt: row.scheduled_at ?? undefined,
    readingTimeMinutes: row.reading_time_minutes ?? undefined,
    metaTitle: row.meta_title ?? undefined,
    metaDescription: row.meta_description ?? undefined,
    canonicalUrl: row.canonical_url ?? undefined,
    ogImage: row.og_image ?? undefined,
    faqJsonld: normalizeFaq(row.faq_jsonld),
    keywords: row.keywords || [],
    viewCount: row.view_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapBlogInputToRow(
  data: BlogInput,
  existingPublishedAt?: string | null,
): Record<string, unknown> {
  // Sanitize HTML content on write
  const cleanHtml = sanitizeHtml(data.contentHtml, SANITIZE_CONFIG)

  // Auto-compute reading time
  const wordCount = cleanHtml.replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean).length
  const readingTime = data.readingTimeMinutes ?? Math.max(1, Math.ceil(wordCount / 200))

  return {
    slug: data.slug,
    title: data.title,
    excerpt: data.excerpt || null,
    content_html: cleanHtml,
    content_json: data.contentJson || null,
    cover_image: data.coverImage || null,
    cover_image_alt: data.coverImageAlt || null,
    author_name: data.authorName,
    author_avatar: data.authorAvatar || null,
    category: data.category || null,
    tags: data.tags,
    status: data.status,
    ...resolveBlogDates({
      status: data.status,
      publishedAt: data.publishedAt,
      scheduledAt: data.scheduledAt,
      existingPublishedAt,
    }),
    reading_time_minutes: readingTime,
    meta_title: data.metaTitle || null,
    meta_description: data.metaDescription || null,
    canonical_url: data.canonicalUrl || null,
    og_image: data.ogImage || null,
    faq_jsonld: data.faqJsonld || null,
    keywords: data.keywords,
  }
}

// ─── Public reads ────────────────────────────────────────────────

export async function getPublishedBlogs(
  page: number = 1,
  limit: number = 12,
  filters?: { category?: string; tag?: string }
): Promise<{ blogs: Blog[]; total: number }> {
  // Public data → cookie-free client (safe inside cached()/ISR/background refresh)
  const supabase = createStaticSupabaseClient()
  if (!supabase) return { blogs: [], total: 0 }

  const from = (page - 1) * limit
  const to = from + limit - 1

  let query = supabase
    .from('blogs')
    .select('*', { count: 'exact' })

  if (filters?.category) {
    query = query.eq('category', filters.category)
  }
  if (filters?.tag) {
    query = query.contains('tags', [filters.tag])
  }

  const { data, error, count } = await query
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
    .order('published_at', { ascending: false })
    .range(from, to)

  if (error) {
    logger.error('[blogs] getPublishedBlogs error:', { detail: error })
    return { blogs: [], total: 0 }
  }

  return {
    blogs: (data as SupabaseBlogRow[]).map(mapBlogRow),
    total: count ?? 0,
  }
}

// Build-time/cookie-free variant for app/sitemap.ts. Fetches only slug +
// updated_at via the static client — sitemap.ts is statically rendered by
// Next.js and cannot use cookies(), so it must never call
// createServerSupabaseClient(). Replicates the same published-visibility
// filter as getPublishedBlogs.
export async function getPublishedBlogsForSitemap(): Promise<{ slug: string; updatedAt: string }[]> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) return []

  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('blogs')
    .select('slug, updated_at')
    .or(`and(status.eq.published,published_at.lte.${now}),and(status.eq.scheduled,scheduled_at.lte.${now})`)

  if (error) {
    logger.error('[getPublishedBlogsForSitemap] Supabase error:', { detail: error.message })
    return []
  }

  return (data ?? []).map((row) => ({ slug: row.slug as string, updatedAt: row.updated_at as string }))
}

export async function getBlogBySlug(slug: string): Promise<Blog | null> {
  // Public data → cookie-free client. Using cookies() here broke generateMetadata,
  // ISR and cached() stale-while-revalidate (fetcher runs outside the request).
  const supabase = createStaticSupabaseClient()
  if (!supabase) return null

  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('blogs')
    .select('*')
    .eq('slug', slug)
    .or(`and(status.eq.published,published_at.lte.${now}),and(status.eq.scheduled,scheduled_at.lte.${now})`)
    .maybeSingle()

  if (error || !data) return null

  // Increment view count fire-and-forget
  const supabaseAdmin = createAdminSupabaseClient()
  if (supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('blogs')
        .update({ view_count: ((data as SupabaseBlogRow).view_count ?? 0) + 1 } as any)
        .eq('id', (data as SupabaseBlogRow).id)
    } catch { /* fire-and-forget */ }
  }

  return mapBlogRow(data as SupabaseBlogRow)
}

export async function getRelatedBlogs(
  blogId: string,
  category?: string,
  limit: number = 3
): Promise<Blog[]> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) return []

  const now = new Date().toISOString()
  let query = supabase
    .from('blogs')
    .select('*')
    .or(`and(status.eq.published,published_at.lte.${now}),and(status.eq.scheduled,scheduled_at.lte.${now})`)
    .neq('id', blogId)
    .order('published_at', { ascending: false })
    .limit(limit)

  if (category) {
    query = query.eq('category', category)
  }

  const { data, error } = await query
  if (error) {
    logger.error('[blogs] getRelatedBlogs error:', { detail: error.message })
    return []
  }
  return ((data as SupabaseBlogRow[]) || []).map(mapBlogRow)
}

// ─── Admin CRUD ──────────────────────────────────────────────────

export async function adminGetAllBlogs(
  page: number = 1,
  limit: number = 20
): Promise<{ blogs: Blog[]; total: number }> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return { blogs: [], total: 0 }

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, error, count } = await supabase
    .from('blogs')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) {
    logger.error('[blogs] adminGetAllBlogs error:', { detail: error })
    return { blogs: [], total: 0 }
  }

  return {
    blogs: (data as SupabaseBlogRow[]).map(mapBlogRow),
    total: count ?? 0,
  }
}

export async function adminGetBlogById(id: string): Promise<Blog | null> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('blogs')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) return null
  return mapBlogRow(data as SupabaseBlogRow)
}

export async function adminGetBlogBySlug(slug: string): Promise<Blog | null> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('blogs')
    .select('*')
    .eq('slug', slug)
    .maybeSingle()

  if (error || !data) return null
  return mapBlogRow(data as SupabaseBlogRow)
}

export async function adminCreateBlog(data: BlogInput): Promise<string> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase not configured')

  const row = mapBlogInputToRow(data)

  const { data: result, error } = await supabase
    .from('blogs')
    .insert(row)
    .select('id')
    .single()

  if (error || !result) throw new Error(error?.message || 'Create failed')
  return result.id
}

export async function adminUpdateBlog(id: string, data: BlogInput): Promise<void> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase not configured')

  // 1. Fetch current image URLs before overwriting
  const { data: existing } = await supabase
    .from('blogs')
    .select('cover_image, author_avatar, og_image, published_at')
    .eq('id', id)
    .single()

  // 2. Write the update
  const row = mapBlogInputToRow(data, existing?.published_at ?? null)
  const { error } = await supabase.from('blogs').update(row).eq('id', id)
  if (error) throw new Error(error.message)

  // 3. Diff and delete orphaned R2 images (fire-and-forget)
  if (existing) {
    cleanupRemovedR2Files(
      [existing.cover_image, existing.author_avatar, existing.og_image],
      [data.coverImage ?? null, data.authorAvatar ?? null, data.ogImage ?? null]
    ).catch(() => { })
  }
}

export async function adminDeleteBlog(id: string): Promise<void> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return

  const { data: existing } = await supabase
    .from('blogs')
    .select('cover_image, og_image, author_avatar')
    .eq('id', id)
    .single()

  await supabase
    .from('blogs')
    .delete()
    .eq('id', id)

  if (existing) {
    const r2Urls = [
      existing.cover_image,
      existing.og_image,
      existing.author_avatar,
    ].filter((url): url is string => !!url && url.startsWith('http'))

    if (r2Urls.length) {
      Promise.allSettled(r2Urls.map((url) => deleteFromR2(url))).catch(() => { })
    }
  }
}

export async function adminToggleBlogStatus(id: string, status: Blog['status']): Promise<void> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase not configured')

  const { data: current, error: readError } = await supabase
    .from('blogs')
    .select('published_at, scheduled_at')
    .eq('id', id)
    .maybeSingle()
  if (readError || !current) throw new Error('Blog not found')

  if (status === 'scheduled' && !(current.scheduled_at && new Date(current.scheduled_at).getTime() > Date.now())) {
    throw new Error('Set a future schedule date in the editor first')
  }

  const update: Record<string, unknown> = { status }
  if (status === 'published') update.published_at = current.published_at ?? new Date().toISOString()
  if (status !== 'scheduled') update.scheduled_at = null

  const { error } = await supabase
    .from('blogs')
    .update(update)
    .eq('id', id)

  if (error) throw new Error(error.message)
}

export async function getAllPublishedBlogSlugs(): Promise<string[]> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return []

  const now = new Date().toISOString()
  const { data } = await supabase
    .from('blogs')
    .select('slug')
    .or(`and(status.eq.published,published_at.lte.${now}),and(status.eq.scheduled,scheduled_at.lte.${now})`)

  return (data || []).map((row: { slug: string }) => row.slug)
}

export const getBlogBySlugCached = cache(async (slug: string) => {
  return cached(
    `blogs:detail:${slug}`,
    5 * 60 * 1000,
    () => getBlogBySlug(slug),
    { staleWhileRevalidateMs: 10 * 60 * 1000 }
  )
})

export const getPublishedBlogsCached = cache(
  async (page: number = 1, limit: number = 12, filters?: { category?: string; tag?: string }) => {
    const cacheKey = `blogs:list:${page}:${limit}:${filters?.category ?? ''}:${filters?.tag ?? ''}`
    return cached(
      cacheKey,
      2 * 60 * 1000,
      () => getPublishedBlogs(page, limit, filters),
      { staleWhileRevalidateMs: 5 * 60 * 1000 }
    )
  }
)