import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateProject } from '@/lib/cache-invalidation'
import { logAdminAction } from '@/lib/admin-audit-server'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { generateFileKey, uploadToR2 } from '@/lib/r2'
import { HousieyCaptureSchema, isSafePublicImageUrl, normalizeHousieyCapture } from '@/lib/housiey-import'
import { adminCreateProject } from '@/services/projects'

export const runtime = 'nodejs'

const MAX_IMAGE_BYTES = 8 * 1024 * 1024 // 8 MB per image
const MAX_MIRRORED_IMAGES = 30

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

function hasValidIngestToken(request: NextRequest): boolean {
  const configured = process.env.RERA_INGEST_TOKEN?.trim()
  if (!configured) return false
  const header = request.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return false
  const provided = header.slice(7).trim()
  if (!provided) return false
  const a = Buffer.from(configured, 'utf8')
  const b = Buffer.from(provided, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function isR2Configured(): boolean {
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME &&
      process.env.NEXT_PUBLIC_R2_PUBLIC_URL,
  )
}

function extFromContentType(ct: string, fallbackUrl: string): string {
  const lower = ct.toLowerCase()
  if (lower.includes('webp')) return 'webp'
  if (lower.includes('png')) return 'png'
  if (lower.includes('avif')) return 'avif'
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg'
  const m = fallbackUrl.match(/\.(jpe?g|png|webp|avif)(?:\?|$)/i)
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg'
}

async function mirrorSingleImage(url: string, slug: string, index: number): Promise<string | null> {
  const safeUrl = isSafePublicImageUrl(url)
  if (!safeUrl) return null
  try {
    const res = await fetch(safeUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/png,image/jpeg,*/*',
      },
      signal: AbortSignal.timeout(10000),
      redirect: 'follow',
    })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.toLowerCase().startsWith('image/')) return null
    if (contentType.toLowerCase().includes('svg')) return null

    const arrayBuf = await res.arrayBuffer()
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) return null

    const ext = extFromContentType(contentType, safeUrl)
    const key = generateFileKey(`${slug}-${index}.${ext}`, ext)
    return await uploadToR2(Buffer.from(arrayBuf), key, contentType.split(';')[0].trim())
  } catch {
    return null
  }
}

async function mirrorImageSet(urls: string[], slug: string): Promise<Map<string, string>> {
  const mapped = new Map<string, string>()
  if (!isR2Configured() || urls.length === 0) return mapped

  const unique = Array.from(new Set(urls)).slice(0, MAX_MIRRORED_IMAGES)
  // Upload in small concurrent batches of 5 to keep memory and latency bounded.
  for (let i = 0; i < unique.length; i += 5) {
    const batch = unique.slice(i, i + 5)
    const results = await Promise.all(
      batch.map(async (url, idx) => [url, await mirrorSingleImage(url, slug, i + idx)] as const),
    )
    for (const [src, r2Url] of results) {
      if (r2Url) mapped.set(src, r2Url)
    }
  }
  return mapped
}

async function allocateUniqueSlug(baseSlug: string): Promise<string> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return baseSlug
  const { data } = await supabase.from('projects').select('slug').like('slug', `${baseSlug}%`)
  const taken = new Set((data ?? []).map((row: { slug: string }) => row.slug))
  if (!taken.has(baseSlug)) return baseSlug
  for (let n = 2; n < 500; n += 1) {
    const candidate = `${baseSlug}-${n}`
    if (!taken.has(candidate)) return candidate
  }
  return `${baseSlug}-${Date.now()}`
}

async function matchExistingBuilderId(builderName: string | undefined): Promise<string | null> {
  if (!builderName?.trim()) return null
  const supabase = createAdminSupabaseClient()
  if (!supabase) return null
  const { data } = await supabase
    .from('builders')
    .select('id, name')
    .ilike('name', builderName.trim())
    .limit(1)
    .maybeSingle()
  return data ? String((data as { id: string }).id) : null
}

/**
 * POST /api/admin/projects/import-housiey
 * Accepts a Housiey property capture from the Propcinity Admin Chrome Extension,
 * mirrors images to Cloudflare R2 (so CSP and Next.js <Image> serve them cleanly),
 * links any matching builder, and creates an unpublished draft project in Supabase.
 */
export async function POST(request: NextRequest) {
  const isTokenAuthed = hasValidIngestToken(request)
  const isSessionAuthed = isTokenAuthed ? false : await isAdminAuthenticated(request)

  if (!isTokenAuthed && !isSessionAuthed) return unauth()

  const body = await request.json().catch(() => null)
  const parsed = HousieyCaptureSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid Housiey property capture payload',
        issues: parsed.error.flatten(),
      },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const normalized = normalizeHousieyCapture(parsed.data)
    const slug = await allocateUniqueSlug(normalized.payload.slug)
    const [builderId, mirroredMap] = await Promise.all([
      matchExistingBuilderId(normalized.payload.builder_name),
      mirrorImageSet(normalized.imageUrls, slug),
    ])

    const mapUrl = (url: string | undefined): string | undefined => {
      if (!url) return undefined
      return mirroredMap.get(url)
    }

    const r2Enabled = isR2Configured()
    const remapList = (urls: string[] | undefined): string[] => {
      if (!urls?.length) return []
      // When R2 is configured, only keep R2-hosted URLs so Next.js <Image> + CSP never break.
      // When R2 isn't configured (e.g. local dev without R2 creds), keep original URLs so admin can see them.
      return r2Enabled
        ? urls.map((u) => mirroredMap.get(u)).filter((u): u is string => Boolean(u))
        : urls
    }

    const finalUnitConfigs = (normalized.payload.unitConfigs ?? []).map((u) => {
      const floorPlan = r2Enabled ? mapUrl(u.floor_plan) : u.floor_plan
      return {
        type: u.type,
        area: u.area,
        price: u.price,
        price_is_plus: u.price_is_plus,
        facing: u.facing,
        images: u.images,
        highlights: u.highlights,
        ...(u.parking != null ? { parking: u.parking } : {}),
        ...(u.min_downpayment != null ? { min_downpayment: u.min_downpayment } : {}),
        ...(floorPlan ? { floor_plan: floorPlan } : {}),
      }
    })

    const finalPayload: Record<string, unknown> = {
      ...normalized.payload,
      slug,
      builder_id: builderId,
      is_published: false,
      images: remapList(normalized.payload.images),
      master_plan_images: remapList(normalized.payload.master_plan_images),
      floor_plan_images: remapList(normalized.payload.floor_plan_images),
      unitConfigs: finalUnitConfigs,
    }

    const id = await adminCreateProject(finalPayload)
    await invalidateProject(slug)

    if (isSessionAuthed) {
      await logAdminAction(request, {
        action: 'project.imported',
        entityType: 'project',
        entityId: id,
        summary: `Imported draft project ${normalized.payload.name} from Housiey`,
        meta: {
          source: 'housiey-extension',
          sourceUrl: normalized.sourceUrl,
          slug,
          unitConfigsCount: finalUnitConfigs.length,
          mirroredImagesCount: mirroredMap.size,
        },
      })
    }

    return NextResponse.json(
      {
        success: true,
        id,
        slug,
        name: normalized.payload.name,
        editUrl: `/admin/projects/${id}/edit`,
        summary: {
          ...normalized.stats,
          mirroredImagesCount: mirroredMap.size,
          r2Mirrored: r2Enabled,
        },
      },
      { status: 201, headers: noStore() },
    )
  } catch (err) {
    console.error('[admin/projects/import-housiey] error:', err)
    Sentry.captureException(err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to import Housiey property' },
      { status: 500, headers: noStore() },
    )
  }
}
