import { createAdminSupabaseClient } from '@/lib/supabase-server'
import type { ManualNearbyLocation } from '@/types/project'
import type { LandmarkCreateInput, LandmarkRecord, LandmarkUpdateInput } from '@/lib/landmark-schema'
import {
  DEFAULT_MAX_PER_CATEGORY,
  calculateNearbyFromLandmarks,
  isValidCoordinate,
  mergeNearbyLocations,
  type CalculateNearbyStats,
} from '@/lib/landmarks'
import { invalidateProject } from '@/lib/cache-invalidation'
import { sameCity } from '@/lib/cities'
import { logger } from '@/lib/logger'

export class DuplicateLandmarkError extends Error {
  constructor(message = 'A landmark with this name and category already exists in this city.') {
    super(message)
    this.name = 'DuplicateLandmarkError'
  }
}

function getAdminClient() {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase admin client is not configured')
  return supabase
}

function mapPgError(error: { code?: string; message: string }): Error {
  if (error.code === '23505') return new DuplicateLandmarkError()
  return new Error(error.message)
}

export async function adminListLandmarks(filters?: {
  city?: string
  category?: string
  activeOnly?: boolean
}): Promise<LandmarkRecord[]> {
  const supabase = getAdminClient()
  let query = supabase
    .from('landmarks')
    .select('*')
    .order('city', { ascending: true })
    .order('category', { ascending: true })
    .order('name', { ascending: true })

  if (filters?.activeOnly) {
    query = query.eq('is_active', true)
  }
  if (filters?.category && filters.category !== 'all') {
    query = query.eq('category', filters.category)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  const rows = (data ?? []) as LandmarkRecord[]
  if (filters?.city && filters.city !== 'all') {
    return rows.filter((row) => sameCity(row.city, filters.city))
  }
  return rows
}

export async function adminCreateLandmark(input: LandmarkCreateInput): Promise<LandmarkRecord> {
  const supabase = getAdminClient()
  const { data, error } = await supabase
    .from('landmarks')
    .insert({
      name: input.name,
      category: input.category,
      city: input.city,
      locality: input.locality ?? null,
      lat: input.lat,
      lng: input.lng,
      is_active: input.is_active ?? true,
    })
    .select('*')
    .single()

  if (error || !data) throw mapPgError(error ?? { message: 'Failed to create landmark' })
  return data as LandmarkRecord
}

export async function adminUpdateLandmark(
  id: string,
  input: LandmarkUpdateInput,
): Promise<LandmarkRecord> {
  const supabase = getAdminClient()
  const { data, error } = await supabase
    .from('landmarks')
    .update({
      ...input,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single()

  if (error || !data) throw mapPgError(error ?? { message: 'Failed to update landmark' })
  return data as LandmarkRecord
}

export async function adminDeleteLandmark(id: string): Promise<LandmarkRecord | null> {
  const supabase = getAdminClient()
  const { data, error } = await supabase
    .from('landmarks')
    .delete()
    .eq('id', id)
    .select('*')
    .maybeSingle()

  if (error) throw new Error(error.message)
  return (data as LandmarkRecord | null) ?? null
}

export async function adminBulkImportLandmarks(items: LandmarkCreateInput[]): Promise<{
  inserted: number
  skipped: number
  errors: string[]
}> {
  const supabase = getAdminClient()
  let inserted = 0
  let skipped = 0
  const errors: string[] = []

  // Fetch existing landmarks once so we can skip duplicates cleanly without failing the whole batch.
  const { data: existingRows, error: fetchError } = await supabase
    .from('landmarks')
    .select('name, category, city')
  if (fetchError) throw new Error(fetchError.message)

  const seen = new Set(
    (existingRows ?? []).map(
      (r: { name: string; category: string; city: string }) =>
        `${r.city.trim().toLowerCase()}::${r.category.trim().toLowerCase()}::${r.name.trim().toLowerCase()}`,
    ),
  )

  const toInsert: Record<string, unknown>[] = []
  for (const item of items) {
    const key = `${item.city.trim().toLowerCase()}::${item.category.trim().toLowerCase()}::${item.name.trim().toLowerCase()}`
    if (seen.has(key)) {
      skipped++
      continue
    }
    seen.add(key)
    toInsert.push({
      name: item.name,
      category: item.category,
      city: item.city,
      locality: item.locality ?? null,
      lat: item.lat,
      lng: item.lng,
      is_active: item.is_active ?? true,
    })
  }

  if (toInsert.length > 0) {
    const { data, error } = await supabase
      .from('landmarks')
      .insert(toInsert)
      .select('id')
    if (error) {
      errors.push(error.message)
    } else {
      inserted = data?.length ?? toInsert.length
    }
  }

  return { inserted, skipped, errors }
}

/**
 * Compute and merge nearby locations for a single project coordinate against the active landmarks table.
 * Safe to call inside project create/update and preview endpoints: never throws on OSRM errors.
 */
export async function computeProjectNearbyFromCatalog(params: {
  lat: number
  lng: number
  city?: string | null
  existing?: ManualNearbyLocation[] | null
  maxPerCategory?: number
  landmarks?: LandmarkRecord[]
}): Promise<{
  nearbyLocations: ManualNearbyLocation[]
  stats: CalculateNearbyStats & { manualCount: number; totalCount: number }
}> {
  const { lat, lng, city, existing, maxPerCategory = DEFAULT_MAX_PER_CATEGORY } = params

  if (!isValidCoordinate(lat, lng)) {
    const preserved = existing ?? []
    return {
      nearbyLocations: preserved,
      stats: {
        candidateCount: 0,
        catalogCount: 0,
        osrmCount: 0,
        haversineCount: 0,
        osrmUsed: false,
        manualCount: preserved.filter((x) => x.source !== 'catalog').length,
        totalCount: preserved.length,
      },
    }
  }

  const catalog =
    params.landmarks ??
    (await adminListLandmarks({
      city: city?.trim() ? city : undefined,
      activeOnly: true,
    }))

  const { items, stats } = await calculateNearbyFromLandmarks({
    lat,
    lng,
    city,
    landmarks: catalog,
    maxPerCategory,
  })

  const merged = mergeNearbyLocations(existing, items)
  const manualCount = merged.filter((x) => x.source !== 'catalog').length

  return {
    nearbyLocations: merged,
    stats: {
      ...stats,
      manualCount,
      totalCount: merged.length,
    },
  }
}

export interface RecalculateSummary {
  projectsProcessed: number
  projectsUpdated: number
  projectsSkippedNoCoords: number
  totalCatalogLinks: number
  osrmMatches: number
  haversineFallbacks: number
}

/**
 * Recalculate and persist `projects.nearby_locations` for matching projects (by city, IDs, or all).
 * Preserves each project's manual entries while refreshing catalog-derived distances via OSRM.
 */
export async function recalculateProjectsNearby(options?: {
  city?: string
  projectIds?: string[]
  maxPerCategory?: number
}): Promise<RecalculateSummary> {
  const supabase = getAdminClient()
  const maxPerCategory = options?.maxPerCategory ?? DEFAULT_MAX_PER_CATEGORY

  // Load all active landmarks once so we don't query the table per project.
  const activeLandmarks = await adminListLandmarks({
    city: options?.city?.trim() ? options.city : undefined,
    activeOnly: true,
  })

  let projQuery = supabase
    .from('projects')
    .select('id, slug, city, lat, lng, nearby_locations')

  if (options?.projectIds && options.projectIds.length > 0) {
    projQuery = projQuery.in('id', options.projectIds)
  }

  const { data: projectRows, error } = await projQuery
  if (error) throw new Error(error.message)

  type ProjectRow = {
    id: string
    slug: string
    city: string | null
    lat: number | null
    lng: number | null
    nearby_locations: ManualNearbyLocation[] | null
  }

  const allProjects = (projectRows ?? []) as ProjectRow[]
  const targets = options?.city?.trim()
    ? allProjects.filter((p) => sameCity(p.city, options.city))
    : allProjects

  const summary: RecalculateSummary = {
    projectsProcessed: targets.length,
    projectsUpdated: 0,
    projectsSkippedNoCoords: 0,
    totalCatalogLinks: 0,
    osrmMatches: 0,
    haversineFallbacks: 0,
  }

  // Process in small batches (concurrency 3) to stay polite to the public OSRM server.
  const CONCURRENCY = 3
  const updatedSlugs: string[] = []

  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY)
    await Promise.all(
      batch.map(async (proj) => {
        if (!isValidCoordinate(proj.lat, proj.lng)) {
          summary.projectsSkippedNoCoords++
          return
        }

        const { nearbyLocations, stats } = await computeProjectNearbyFromCatalog({
          lat: proj.lat!,
          lng: proj.lng!,
          city: proj.city,
          existing: Array.isArray(proj.nearby_locations) ? proj.nearby_locations : [],
          maxPerCategory,
          landmarks: activeLandmarks,
        })

        const { error: updateErr } = await supabase
          .from('projects')
          .update({ nearby_locations: nearbyLocations })
          .eq('id', proj.id)

        if (updateErr) {
          logger.error(`[landmarks/recalculate] Failed updating project ${proj.id}:`, { detail: updateErr.message })
          return
        }

        summary.projectsUpdated++
        summary.totalCatalogLinks += stats.catalogCount
        summary.osrmMatches += stats.osrmCount
        summary.haversineFallbacks += stats.haversineCount
        if (proj.slug) updatedSlugs.push(proj.slug)
      }),
    )
  }

  // Bust caches for updated projects.
  if (updatedSlugs.length > 0) {
    await Promise.allSettled(updatedSlugs.map((slug) => invalidateProject(slug)))
  }

  return summary
}
