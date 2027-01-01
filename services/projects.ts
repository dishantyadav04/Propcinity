import { after } from 'next/server'
import { cache } from 'react'
import { createAdminSupabaseClient, createServerSupabaseClient, createStaticSupabaseClient } from '@/lib/supabase-server'
import { cached } from '@/lib/server-cache'
import { Project, UnitConfig, BuilderProject, ReraDossierSummary } from '@/types/project'
import type { ProjectAnalytics } from '@/types/project'
import { fillDailyViews } from '@/lib/project-view'
import { bhkMatchLevel } from '@/lib/matched-units'
import { MOCK_PROJECTS } from '@/lib/mock-data'
import { deleteFromR2, cleanupRemovedR2Files } from '@/lib/r2'
import { SANITIZE_CONFIG } from '@/lib/sanitize'
import {
  aggregateReraSummaries,
  collectProjectReraIds,
  summarizeReraDbRow,
  type ReraDossierDbRow,
} from '@/lib/rera/summary'
import { extractReraIdsFromString } from '@/lib/rera/capture-format'
import sanitizeHtml from 'sanitize-html'
import * as Sentry from '@sentry/nextjs'
import { logger } from '@/lib/logger'

function sanitizeDates(obj: Record<string, unknown>): Record<string, unknown> {
  const DATE_FIELDS = ['possession_date', 'rera_expiry', 'rera_possession_date', 'rera_link', 'brochure_url']
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) =>
      DATE_FIELDS.includes(k) && v === '' ? [k, null] : [k, v]
    )
  )
}

type SupabaseProjectRow = {
  id: string
  slug: string
  name: string
  builder_id?: string
  builder_name: string
  builder_logo?: string
  builder_years_experience?: number
  builder_completed_projects?: number
  builder_cities?: string[]
  builder_top_projects?: unknown[]
  builder_description?: string
  location: string
  city: string
  lat: number
  lng: number
  tagline: string
  description: string
  rera_id: string
  rera_status?: string
  rera_expiry: string
  rera_link?: string
  possession_date: string
  rera_possession_date?: string
  updated_at?: string | null
  pros: string[] | null
  cons: string[] | null
  amenities: string[] | null
  internal_amenities?: string[]
  external_amenities?: string[]
  images: string[] | null
  construction_status: 'pre_launch' | 'under_construction' | 'ready_to_move'
  construction_percent: number
  is_published: boolean
  publish_at?: string | null
  rera_registrations?: unknown[]
  land_parcel_acres?: number
  total_towers?: number
  floors_per_tower?: string
  nearby_locations?: unknown[]
  master_plan_images?: string[]
  floor_plan_images?: string[]
  litigation?: boolean
  litigation_details?: string
  commencement_certificate?: boolean
  occupancy_certificate?: boolean
  legal_notes?: string
  payment_plans?: unknown[]
  bank_approvals?: unknown[]
  brochure_url?: string
}

type SupabaseUnitConfigRow = {
  id: string
  type: string
  area: number
  price: number
  price_is_plus: boolean
  price_per_sqft: number
  floor_plan: string | null
  facing: string[] | null
  images: string[] | null
  highlights: string[] | null
  parking: number | null
  min_downpayment: number | null
}

function mapUnitConfig(row: SupabaseUnitConfigRow): UnitConfig {
  return {
    id: row.id,
    type: row.type,
    area: Number(row.area),
    price: Number(row.price),
    priceIsPlus: !!row.price_is_plus,
    pricePerSqFt: Number(row.price_per_sqft),
    facing: row.facing || [],
    floorPlan: row.floor_plan ?? undefined,
    highlights: row.highlights || [],
    minDownpayment: row.min_downpayment ?? undefined,
    parking: row.parking ?? undefined,
  }
}

function mapProject(row: SupabaseProjectRow & Record<string, unknown>, unitConfigs: SupabaseUnitConfigRow[]): Project {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    builderName: row.builder_name,
    builderLogo: row.builder_logo,
    builderYearsExperience: row.builder_years_experience,
    builderCompletedProjects: row.builder_completed_projects,
    builderCities: row.builder_cities || [],
    builderTopProjects: (row.builder_top_projects || []) as BuilderProject[],
    builderDescription: row.builder_description,
    location: row.location,
    city: row.city,
    lat: Math.round(Number(row.lat) * 1000) / 1000,
    lng: Math.round(Number(row.lng) * 1000) / 1000,
    tagline: row.tagline,
    description: row.description,
    reraId: row.rera_id,
    reraExpiry: row.rera_expiry,
    reraLink: row.rera_link,
    reraStatus: (row.rera_status ?? null) as Project['reraStatus'],
    possessionDate: row.possession_date,
    reraPossessionDate: row.rera_possession_date,
    updatedAt: row.updated_at ?? null,
    landParcelAcres: row.land_parcel_acres,
    totalTowers: row.total_towers,
    floorsPerTower: row.floors_per_tower,
    unitConfigs: unitConfigs.map(mapUnitConfig),
    pros: row.pros || [],
    cons: row.cons && row.cons.length > 0 ? row.cons : ['No major downside data available yet.'],
    amenities: row.amenities || [],
    internalAmenities: row.internal_amenities || [],
    externalAmenities: row.external_amenities || [],
    images: row.images || [],
    constructionStatus: row.construction_status,
    constructionPercent: row.construction_percent ?? null,
    litigation: !!row.litigation,
    litigationDetails: row.litigation_details,
    commencementCertificate: typeof row.commencement_certificate === 'boolean' ? row.commencement_certificate : undefined,
    occupancyCertificate: typeof row.occupancy_certificate === 'boolean' ? row.occupancy_certificate : undefined,
    legalNotes: row.legal_notes,
    paymentPlans: (row.payment_plans || []) as Project['paymentPlans'],
    bankApprovals: (row.bank_approvals || []) as Project['bankApprovals'],
    maintenancePerSqft: (row.maintenance_per_sqft as number | null) ?? undefined,
    parkingCharge: (row.parking_charge as number | null) ?? undefined,
    brochureUrl: row.brochure_url,
    nearbyLocations: (row.nearby_locations || []) as Project['nearbyLocations'],
    masterPlanImages: row.master_plan_images || [],
    floorPlanImages: row.floor_plan_images || [],
    reraRegistrations: (row.rera_registrations || []) as Project['reraRegistrations'],
    isPublished: row.is_published,
    publishAt: (row.publish_at as string | null) ?? null,
  }
}

async function fetchUnitConfigsByProjectIds(
  projectIds: string[]
): Promise<Map<string, SupabaseUnitConfigRow[]>> {
  if (!projectIds.length) return new Map()

  // Public data → cookie-free client (keeps the listing cacheable; see getPublishedProjects)
  const supabase = createStaticSupabaseClient()
  if (!supabase) return new Map()
  const { data } = await supabase
    .from('unit_configs')
    .select('*')
    .in('project_id', projectIds)

  const grouped = new Map<string, SupabaseUnitConfigRow[]>()

  for (const row of (data || []) as (SupabaseUnitConfigRow & { project_id: string })[]) {
    const existing = grouped.get(row.project_id) || []
    existing.push(row)
    grouped.set(row.project_id, existing)
  }

  return grouped
}

/**
 * Batch-fetches compact MahaRERA dossier summaries for a list of projects in one query.
 * Cookie-free (public RLS read) and fail-soft so missing migrations or transient RERA read errors
 * never block project listings.
 */
async function attachReraSummaries(projects: Project[]): Promise<Project[]> {
  if (!projects.length) return projects

  const idsPerProject = projects.map((p) => collectProjectReraIds(p))
  const allReraIds = Array.from(new Set(idsPerProject.flat()))
  if (!allReraIds.length) return projects

  const supabase = createStaticSupabaseClient()
  if (!supabase) return projects

  try {
    const { data, error } = await supabase
      .from('rera_dossiers')
      .select(
        'rera_id, status, registration_date, original_completion_date, revised_completion_date, total_units, sold_units, complaints_count, litigations_count, construction_pct, captured_at, dossier, changelog',
      )
      .in('rera_id', allReraIds)

    if (error || !data?.length) return projects

    const byId = new Map<string, ReraDossierSummary>()
    for (const row of data as ReraDossierDbRow[]) {
      const summary = summarizeReraDbRow(row)
      byId.set(summary.reraId, summary)
    }

    return projects.map((project, idx) => {
      const summaries = idsPerProject[idx]
        .map((id) => byId.get(id))
        .filter((s): s is ReraDossierSummary => Boolean(s))
      if (!summaries.length) return project
      return { ...project, reraSummary: aggregateReraSummaries(summaries) }
    })
  } catch (err) {
    logger.warn('[attachReraSummaries] failed to load MahaRERA summaries:', { detail: err })
    return projects
  }
}

export const PROJECT_CARD_COLUMNS =
  'id, slug, name, builder_id, builder_name, builder_logo, location, city, lat, lng, tagline, rera_id, rera_status, rera_expiry, rera_registrations, possession_date, rera_possession_date, updated_at, pros, cons, amenities, images, construction_status, construction_percent, is_published, litigation, land_parcel_acres, total_towers, floors_per_tower, bank_approvals, maintenance_per_sqft, parking_charge'

export interface PublishedProjectsFilter {
  budgetMin?: number
  budgetMax?: number
  propertyTypes?: string[]
  excludeIds?: string[]
  city?: string
  slim?: boolean
}

export interface PaginatedProjectsResult {
  items: Project[]
  page: number
  limit: number
  total: number
  totalPages: number
  hasMore: boolean
}

export async function getPublishedProjects(filters?: PublishedProjectsFilter): Promise<Project[]> {
  // Public listing → cookie-free client. createServerSupabaseClient() reads cookies(), which
  // forced /explore to render on the server for every click (slow navigation) and broke
  // cached() background refresh. projects_public + published unit_configs are anon-readable.
  const supabase = createStaticSupabaseClient()
  if (!supabase) {
    if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') return MOCK_PROJECTS
    logger.warn('[getPublishedProjects] Supabase client unavailable — missing env vars. Returning empty list.')
    return []
  }

  let query = supabase
    .from('projects_public')
    .select(filters?.slim ? PROJECT_CARD_COLUMNS : '*')
    .order('construction_percent', { ascending: false })

  if (filters?.city) {
    query = query.ilike('city', filters.city)
  }

  if (filters?.excludeIds?.length) {
    query = query.not('id', 'in', `(${filters.excludeIds.join(',')})`)
  }

  const { data: projects, error } = await query
  if (error) {
    logger.error('[getPublishedProjects] Supabase error:', { details: [error.message, error.code] })
    return []
  }
  if (!projects) return []

  const unitConfigMap = await fetchUnitConfigsByProjectIds(
    (projects as unknown as SupabaseProjectRow[]).map((project) => project.id)
  )

  const results: Project[] = []

  for (const project of projects as unknown as SupabaseProjectRow[]) {
    const unitConfigs = unitConfigMap.get(project.id) || []
    const matchingUnits = filters?.propertyTypes?.length
      ? unitConfigs.filter((unit) => filters.propertyTypes!.includes(unit.type))
      : unitConfigs

    if (matchingUnits.length === 0 && filters?.propertyTypes?.length) continue

    if (filters?.budgetMin || filters?.budgetMax) {
      const hasMatch = matchingUnits.some((unit) =>
        (!filters.budgetMin || Number(unit.price) >= filters.budgetMin) &&
        (!filters.budgetMax || Number(unit.price) <= filters.budgetMax)
      )

      if (!hasMatch) continue
    }

    results.push(mapProject(project, unitConfigs))
  }

  return attachReraSummaries(results)
}

/**
 * Server-side paginated catalog read using a slim card-only DB projection by default.
 * When no unit-level filters (budget/propertyTypes) are active, uses DB-level `.range()` +
 * `count: 'exact'` so only the requested page is fetched from Postgres.
 */
export async function getPublishedProjectsPaginated(
  filters: PublishedProjectsFilter & { page?: number; limit?: number } = {},
): Promise<PaginatedProjectsResult> {
  const page = Math.max(1, Math.floor(filters.page ?? 1))
  const limit = Math.min(60, Math.max(1, Math.floor(filters.limit ?? 24)))
  const hasUnitFilters = Boolean(
    filters.budgetMin || filters.budgetMax || filters.propertyTypes?.length,
  )

  const supabase = createStaticSupabaseClient()
  if (!supabase) {
    const fallback = process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true' ? MOCK_PROJECTS : []
    const start = (page - 1) * limit
    const items = fallback.slice(start, start + limit)
    const total = fallback.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    return { items, page, limit, total, totalPages, hasMore: page < totalPages }
  }

  if (hasUnitFilters) {
    const all = await getPublishedProjects({ ...filters, slim: filters.slim ?? true })
    const total = all.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const start = (page - 1) * limit
    const items = all.slice(start, start + limit)
    return { items, page, limit, total, totalPages, hasMore: page < totalPages }
  }

  const from = (page - 1) * limit
  const to = from + limit - 1
  const columns = (filters.slim ?? true) ? PROJECT_CARD_COLUMNS : '*'

  let query = supabase
    .from('projects_public')
    .select(columns, { count: 'exact' })
    .order('construction_percent', { ascending: false })
    .range(from, to)

  if (filters.city) {
    query = query.ilike('city', filters.city)
  }
  if (filters.excludeIds?.length) {
    query = query.not('id', 'in', `(${filters.excludeIds.join(',')})`)
  }

  const { data: rows, count, error } = await query
  if (error || !rows) {
    if (error) {
      logger.error('[getPublishedProjectsPaginated] Supabase error:', {
        details: [error.message, error.code],
      })
    }
    return { items: [], page, limit, total: 0, totalPages: 1, hasMore: false }
  }

  const typedRows = rows as unknown as SupabaseProjectRow[]
  const unitConfigMap = await fetchUnitConfigsByProjectIds(typedRows.map((p) => p.id))
  const mapped = typedRows.map((p) => mapProject(p, unitConfigMap.get(p.id) || []))
  const items = await attachReraSummaries(mapped)

  const total = count ?? items.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  return { items, page, limit, total, totalPages, hasMore: page < totalPages }
}

// Build-time-safe variant for generateStaticParams. Fetches only slugs,
// via a cookie-free client, so it can run without a request context.
// Note: projects_public view already filters is_published=true at DB level.
export async function getPublishedProjectSlugs(): Promise<string[]> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) {
    if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') {
      return MOCK_PROJECTS.map((p) => p.slug)
    }
    return []
  }

  const { data, error } = await supabase
    .from('projects_public')
    .select('slug')

  if (error) {
    logger.error('[getPublishedProjectSlugs] Supabase error:', { details: [error.message, error.code] })
    return []
  }

  return (data ?? []).map((row) => row.slug as string)
}

// Build-time/cookie-free variant for app/sitemap.ts. Fetches only slug +
// updated_at via the static client — sitemap.ts is statically rendered by
// Next.js and cannot use cookies(), so it must never call
// createServerSupabaseClient(). projects_public view already filters
// is_published=true at DB level.
export async function getPublishedProjectsForSitemap(): Promise<{ slug: string; updatedAt: string | null }[]> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) return []

  const { data, error } = await supabase
    .from('projects_public')
    .select('slug, updated_at')

  if (error) {
    logger.error('[getPublishedProjectsForSitemap] Supabase error:', { details: [error.message, error.code] })
    return []
  }

  return (data ?? []).map((row) => ({ slug: row.slug as string, updatedAt: row.updated_at as string | null }))
}

/** Admin-only read by id, including unpublished projects, for previews. */
export async function adminGetProjectById(id: string): Promise<Project | null> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('projects')
    .select('*, unit_configs(*)')
    .eq('id', id)
    .single()
  if (error || !data) return null
  const row = data as SupabaseProjectRow & Record<string, unknown> & {
    unit_configs?: SupabaseUnitConfigRow[]
  }
  return mapProject(row, row.unit_configs ?? [])
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') return MOCK_PROJECTS.find(p => p.slug === slug) || null
    return null
  }
  const { data: project, error } = await supabase
    .from('projects_public')
    .select('*')
    .eq('slug', slug)
    .single()

  if (error) {
    // PGRST116 = "no rows" from .single() → genuinely not found (404 is correct).
    if (error.code === 'PGRST116') return null
    // Any other error is a transient/infra failure. Throw so the page returns a 5xx
    // (Google retries) instead of rendering a noindex "not found" page.
    logger.error('[getProjectBySlug] Supabase error:', { details: [error.message, error.code] })
    throw error
  }
  if (!project) return null

  const unitConfigMap = await fetchUnitConfigsByProjectIds([project.id])
  const row = project as SupabaseProjectRow
  const mapped = mapProject(row, unitConfigMap.get(row.id) || [])

  // Join-at-read: overlay rich builder-table data as a fallback so the
  // "About Builder" section self-heals for all existing projects without
  // a backfill migration. Project-level values win if already set.
  let builderId = row.builder_id

  // Pre-migration fallback: if projects_public doesn't expose builder_id yet,
  // read it straight from the underlying projects table (same published row).
  if (!builderId) {
    const { data } = await supabase
      .from('projects')
      .select('builder_id')
      .eq('id', row.id)
      .maybeSingle()
    builderId = data?.builder_id ?? undefined
  }

  if (builderId) {
    const { data: builder } = await supabase
      .from('builders')
      .select('logo_url, description, years_in_business, total_projects_delivered')
      .eq('id', builderId)
      .maybeSingle()

    if (builder) {
      mapped.builderLogo ??= builder.logo_url ?? undefined
      mapped.builderDescription ??= builder.description ?? undefined
      mapped.builderYearsExperience ??= builder.years_in_business ?? undefined
      mapped.builderCompletedProjects ??= builder.total_projects_delivered ?? undefined
    }
  }

  // Builder descriptions are rich-text HTML from the admin editor — sanitize
  // server-side so the client can safely render via dangerouslySetInnerHTML.
  if (mapped.builderDescription) {
    mapped.builderDescription = sanitizeHtml(mapped.builderDescription, SANITIZE_CONFIG)
  }

  const [withRera] = await attachReraSummaries([mapped])
  return withRera ?? mapped
}

export async function getProjectsByIds(ids: string[]): Promise<Project[]> {
  if (!ids.length) return []

  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') return MOCK_PROJECTS.filter(p => ids.includes(p.id))
    return []
  }
  const { data: projects } = await supabase
    .from('projects_public')
    .select('*')
    .in('id', ids)

  if (!projects?.length) return []

  const unitConfigMap = await fetchUnitConfigsByProjectIds(
    (projects as SupabaseProjectRow[]).map((project) => project.id)
  )

  const mapped = (projects as SupabaseProjectRow[]).map((project) =>
    mapProject(project, unitConfigMap.get(project.id) || [])
  )

  return attachReraSummaries(mapped)
}

/** Cheap slug lookup so DELETE/PATCH routes can revalidate the exact static page without a full project fetch. */
export async function getProjectSlugById(id: string): Promise<string | null> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return null
  const { data } = await supabase.from('projects').select('slug').eq('id', id).single()
  return data?.slug ?? null
}

/** Top-level project row for audit diffs (no joined unit configs). */
export async function adminGetProjectSnapshot(id: string): Promise<Record<string, unknown> | null> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return null
  const { data } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
  return (data as Record<string, unknown> | null) ?? null
}

/** First-party daily views plus lead counts for the admin analytics page. */
export async function adminGetProjectAnalytics(
  id: string,
  days = 30,
): Promise<ProjectAnalytics> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Admin Supabase client unavailable')

  const safeDays = Math.min(90, Math.max(1, Math.floor(days)))
  const since = new Date(Date.now() - (safeDays - 1) * 86_400_000)
    .toISOString()
    .slice(0, 10)

  const [statsResult, leadsResult] = await Promise.all([
    supabase
      .from('project_daily_stats')
      .select('day, views')
      .eq('project_id', id)
      .gte('day', since)
      .order('day', { ascending: true }),
    supabase
      .from('leads')
      .select('status')
      .eq('project_id', id),
  ])

  if (statsResult.error) throw statsResult.error
  if (leadsResult.error) throw leadsResult.error

  const daily = fillDailyViews(
    (statsResult.data ?? []).map((row: { day: string; views: number }) => ({
      day: String(row.day),
      views: Number(row.views) || 0,
    })),
    safeDays,
  )

  const byStatus: Record<string, number> = {}
  for (const row of leadsResult.data ?? []) {
    const status = String((row as { status: string }).status)
    byStatus[status] = (byStatus[status] ?? 0) + 1
  }

  return {
    daily,
    totalViews: daily.reduce((sum, row) => sum + row.views, 0),
    leads: {
      total: leadsResult.data?.length ?? 0,
      byStatus,
    },
  }
}

export async function adminGetAllProjects(page = 1, limit = 50, location?: string): Promise<{ projects: unknown[]; total: number; page: number; limit: number }> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') return { projects: MOCK_PROJECTS, total: MOCK_PROJECTS.length, page, limit }
    throw new Error('Admin Supabase client unavailable. Check SUPABASE_SERVICE_ROLE_KEY.')
  }
  const from = (page - 1) * limit
  const to = from + limit - 1

  let query = supabase
    .from('projects')
    .select('*, unit_configs(*)', { count: 'exact' })
    .order('created_at', { ascending: false })

  if (location && location.trim()) {
    query = query.ilike('location', `%${location.trim()}%`)
  }

  const { data, error, count } = await query.range(from, to)

  type AdminProjectRow = SupabaseProjectRow & Record<string, unknown> & {
    unit_configs?: SupabaseUnitConfigRow[] | null
  }

  const mapped = ((data || []) as AdminProjectRow[]).map((row) => ({
    ...row,
    // Explicit camelCase mappings — list page reads Project type (camelCase),
    // but the DB row spread only gives snake_case. Without these, values are undefined.
    isPublished: !!row.is_published,
    publishAt: row.publish_at ?? null,
    constructionStatus: row.construction_status,
    constructionPercent: row.construction_percent ?? null,
    unitConfigs: (row.unit_configs || []).map((u) => ({
      id: u.id,
      type: u.type,
      area: Number(u.area),
      price: Number(u.price),
      priceIsPlus: !!u.price_is_plus,
      pricePerSqFt: Number(u.price_per_sqft),
      facing: u.facing || [],
      floorPlan: u.floor_plan,
      highlights: u.highlights || [],
      minDownpayment: u.min_downpayment,
      parking: u.parking,
    })),
  }))
  return { projects: mapped, total: count ?? 0, page, limit }
}

export async function adminCreateProject(projectData: Record<string, unknown>): Promise<string> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase not configured')
  const { unitConfigs, ...project } = projectData as {
    unitConfigs?: Record<string, unknown>[]
  }

  const { data, error } = await supabase
    .from('projects')
    .insert(sanitizeDates(project as Record<string, unknown>))
    .select('id')
    .single()

  if (error || !data) throw new Error(error?.message || 'Create failed')

  if (unitConfigs?.length) {
    const { error: unitError } = await supabase.from('unit_configs').insert(
      unitConfigs.map((unit) => ({ ...unit, project_id: data.id }))
    )
    if (unitError) {
      logger.error('[adminCreateProject] unit_configs insert failed:', { detail: unitError.message })
      throw new Error(`unit_configs insert failed: ${unitError.message}`)
    }
  }

  return data.id
}

/** Copy a DB row without the listed keys (ids, timestamps, generated columns). */
function omitKeys(row: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const drop = new Set(keys)
  return Object.fromEntries(Object.entries(row).filter(([key]) => !drop.has(key)))
}

/** First free `<slug>-copy`, `<slug>-copy-2`, ... for a cloned project. */
async function uniqueCloneSlug(
  supabase: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  sourceSlug: string
): Promise<string> {
  const root = `${sourceSlug}-copy`
  const { data } = await supabase.from('projects').select('slug').like('slug', `${root}%`)
  const taken = new Set((data ?? []).map((row: { slug: string }) => row.slug))

  if (!taken.has(root)) return root
  for (let n = 2; n < 1000; n++) {
    const candidate = `${root}-${n}`
    if (!taken.has(candidate)) return candidate
  }
  throw new Error('Could not allocate a clone slug')
}

/**
 * Copy a project and its units into a new, unpublished draft with a fresh slug.
 * Generated columns (unit_configs.price_per_sqft) and row ids are not copied.
 */
export async function adminCloneProject(id: string): Promise<{ id: string; slug: string }> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Database not configured')

  const { data: source, error } = await supabase
    .from('projects')
    .select('*, unit_configs(*)')
    .eq('id', id)
    .single()
  if (error || !source) throw new Error('Project not found')

  const sourceRow = source as Record<string, unknown> & { unit_configs?: Record<string, unknown>[] }
  const sourceSlug = String(sourceRow.slug)
  const sourceName = String(sourceRow.name)
  // Ids and timestamps are per-row; slug/name are replaced below; units are cloned separately.
  const sourceProject = omitKeys(sourceRow, ['id', 'created_at', 'updated_at', 'slug', 'name', 'unit_configs'])

  const slug = await uniqueCloneSlug(supabase, sourceSlug)

  const { data: created, error: insertError } = await supabase
    .from('projects')
    .insert({
      ...sourceProject,
      slug,
      name: `${sourceName} (Copy)`,
      is_published: false,
    })
    .select('id')
    .single()
  if (insertError || !created) {
    throw new Error(insertError?.message || 'Clone failed')
  }

  const units = (sourceRow.unit_configs ?? []).map((unit) => ({
    // price_per_sqft is a generated column; copying it would fail the insert.
    ...omitKeys(unit, ['id', 'project_id', 'price_per_sqft', 'created_at', 'updated_at']),
    project_id: created.id,
  }))

  if (units.length) {
    const { error: unitError } = await supabase.from('unit_configs').insert(units)
    if (unitError) {
      // Never leave a half-cloned project behind.
      await supabase.from('projects').delete().eq('id', created.id)
      throw new Error(`unit_configs clone failed: ${unitError.message}`)
    }
  }

  return { id: created.id, slug }
}

export interface ProjectImportInput {
  line: number
  name: string
  payload: Record<string, unknown>
}

export interface ProjectImportResult {
  created: { line: number; id: string; slug: string }[]
  failed: { line: number; name: string; error: string }[]
}

/**
 * Insert parsed CSV rows one by one so a bad row cannot roll back the batch.
 * Slug collisions are retried with -2, -3, ... instead of failing the import.
 */
export async function adminImportProjects(rows: ProjectImportInput[]): Promise<ProjectImportResult> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Database not configured')

  const result: ProjectImportResult = { created: [], failed: [] }

  for (const row of rows) {
    const baseSlug = String(row.payload.slug || '').trim()
    let saved = false
    let failure = 'Could not save this row.'

    for (let attempt = 1; attempt <= 20; attempt++) {
      const slug = attempt === 1 ? baseSlug : `${baseSlug}-${attempt}`
      const { data, error } = await supabase
        .from('projects')
        .insert({ ...row.payload, slug })
        .select('id')
        .single()

      if (!error && data) {
        result.created.push({ line: row.line, id: data.id, slug })
        saved = true
        break
      }
      if (error?.code !== '23505') {
        logger.error('[adminImportProjects] insert failed:', { detail: error?.message })
        break
      }
      failure = 'Could not find a free slug for this row.'
    }

    if (!saved) result.failed.push({ line: row.line, name: row.name, error: failure })
  }

  return result
}

export async function adminUpdateProject(
  id: string,
  projectData: Record<string, unknown>
): Promise<void> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Database not configured')

  interface AdminUpdateProjectPayload extends Record<string, unknown> {
    unitConfigs?: Array<Record<string, unknown>>
    builderName?: unknown
    builderLogo?: unknown
    builderYearsExperience?: unknown
    builderCompletedProjects?: unknown
    builderCities?: unknown
    builderTopProjects?: unknown
    builderDescription?: unknown
    reraId?: unknown
    reraExpiry?: unknown
    reraLink?: unknown
    reraStatus?: unknown
    possessionDate?: unknown
    reraPossessionDate?: unknown
    landParcelAcres?: unknown
    totalTowers?: unknown
    floorsPerTower?: unknown
    constructionStatus?: unknown
    constructionPercent?: unknown
    litigationDetails?: unknown
    commencementCertificate?: unknown
    occupancyCertificate?: unknown
    legalNotes?: unknown
    brochureUrl?: string | null
    paymentPlans?: unknown
    bankApprovals?: unknown
    nearbyLocations?: unknown
    internalAmenities?: unknown
    externalAmenities?: unknown
    reraRegistrations?: unknown
    masterPlanImages?: string[]
    floorPlanImages?: string[]
    publishAt?: unknown
  }

  type ExistingUnitFiles = {
    id: string
    floor_plan?: string | null
    images?: string[] | null
  }

  type IncomingUnitFiles = Record<string, unknown> & {
    floorPlan?: string | null
    floor_plan?: string | null
    images?: string[] | null
  }

  const {
    unitConfigs,
    // Strip camelCase fields — mapped to snake_case below
    builderName, builderLogo, builderYearsExperience, builderCompletedProjects,
    builderCities, builderTopProjects, builderDescription,
    reraId, reraExpiry, reraLink, reraStatus, possessionDate, reraPossessionDate,
    landParcelAcres, totalTowers, floorsPerTower,
    constructionStatus, constructionPercent,
    litigationDetails, commencementCertificate, occupancyCertificate, legalNotes,
    brochureUrl, paymentPlans, bankApprovals,
    nearbyLocations, internalAmenities, externalAmenities, reraRegistrations, masterPlanImages, floorPlanImages,
    publishAt,
    ...project
  } = projectData as AdminUpdateProjectPayload

  // ── 1. Fetch existing image URLs from DB before overwriting ──────────────
  const { data: existing } = await supabase
    .from('projects')
    .select('images, master_plan_images, floor_plan_images, brochure_url, unit_configs(id, floor_plan, images)')
    .eq('id', id)
    .single()

  // Re-map camelCase fields that have DB columns to their snake_case equivalents
  const snakeMapped: Record<string, unknown> = {
    ...(nearbyLocations !== undefined && { nearby_locations: nearbyLocations }),
    ...(internalAmenities !== undefined && { internal_amenities: internalAmenities }),
    ...(externalAmenities !== undefined && { external_amenities: externalAmenities }),
    ...(reraRegistrations !== undefined && { rera_registrations: reraRegistrations }),
    ...(masterPlanImages !== undefined && { master_plan_images: masterPlanImages }),
    ...(floorPlanImages !== undefined && { floor_plan_images: floorPlanImages }),
    ...(reraStatus !== undefined && { rera_status: reraStatus }),
    ...(possessionDate !== undefined && { possession_date: possessionDate }),
    ...(reraPossessionDate !== undefined && { rera_possession_date: reraPossessionDate }),
    ...(constructionStatus !== undefined && { construction_status: constructionStatus }),
    ...(constructionPercent !== undefined && { construction_percent: constructionPercent }),
    ...(landParcelAcres !== undefined && { land_parcel_acres: landParcelAcres }),
    ...(totalTowers !== undefined && { total_towers: totalTowers }),
    ...(floorsPerTower !== undefined && { floors_per_tower: floorsPerTower }),
    ...(litigationDetails !== undefined && { litigation_details: litigationDetails }),
    ...(commencementCertificate !== undefined && { commencement_certificate: commencementCertificate }),
    ...(occupancyCertificate !== undefined && { occupancy_certificate: occupancyCertificate }),
    ...(legalNotes !== undefined && { legal_notes: legalNotes }),
    ...(brochureUrl !== undefined && { brochure_url: brochureUrl }),
    ...(paymentPlans !== undefined && { payment_plans: paymentPlans }),
    ...(bankApprovals !== undefined && { bank_approvals: bankApprovals }),
  }

  // ── 2. Write the update ──────────────────────────────────────────────────
  const { error: updateError } = await supabase
    .from('projects')
    .update(sanitizeDates({ ...project, ...snakeMapped } as Record<string, unknown>))
    .eq('id', id)

  if (updateError) {
    logger.error('[adminUpdateProject] project update failed:', { detail: updateError.message })
    throw new Error(`Project update failed: ${updateError.message}`)
  }

  // ── 3. Handle unit_configs sync — diff by ID instead of delete+reinsert,
  //      so existing IDs (and any leads.unit_config_id referencing them)
  //      stay stable across edits. ────────────────────────────────────────
  if (unitConfigs !== undefined) {
    const existingUnits: ExistingUnitFiles[] =
      (existing as { unit_configs?: ExistingUnitFiles[] | null } | null)?.unit_configs ?? []
    const existingIds = new Set(existingUnits.map((u) => u.id))
    const incoming = unitConfigs as Array<Record<string, unknown>>
    const incomingIds = new Set(incoming.filter((u) => u.id).map((u) => u.id as string))

    const idsToDelete = [...existingIds].filter((eid) => !incomingIds.has(eid))
    const toUpdate = incoming.filter((u) => u.id && existingIds.has(u.id as string))
    const toInsert = incoming.filter((u) => !u.id || !existingIds.has(u.id as string))

    if (idsToDelete.length) {
      const { error: delError } = await supabase
        .from('unit_configs')
        .delete()
        .in('id', idsToDelete)
      if (delError) {
        logger.error('[adminUpdateProject] unit_configs delete failed:', { detail: delError.message })
        throw new Error(`unit_configs delete failed: ${delError.message}`)
      }
    }

    for (const unit of toUpdate) {
      const { id: unitId, ...patch } = unit
      const { error: updError } = await supabase
        .from('unit_configs')
        .update(patch)
        .eq('id', unitId as string)
      if (updError) {
        logger.error('[adminUpdateProject] unit_configs update failed:', { detail: updError.message })
        throw new Error(`unit_configs update failed: ${updError.message}`)
      }
    }

    if (toInsert.length) {
      const { error: insError } = await supabase.from('unit_configs').insert(
        toInsert.map((unit) => {
          const { id: _drop, ...rest } = unit
          return { ...rest, project_id: id }
        })
      )
      if (insError) {
        logger.error('[adminUpdateProject] unit_configs insert failed:', { detail: insError.message })
        throw new Error(`unit_configs insert failed: ${insError.message}`)
      }
    }
  }

  // ── 4. Diff and delete orphaned R2 images (fire-and-forget) ─────────────
  if (existing) {
    // Project-level image arrays
    if (masterPlanImages !== undefined) {
      cleanupRemovedR2Files(existing.master_plan_images ?? [], masterPlanImages).catch(() => { })
    }
    if (floorPlanImages !== undefined) {
      cleanupRemovedR2Files(existing.floor_plan_images ?? [], floorPlanImages).catch(() => { })
    }
    if (project.images !== undefined) {
      cleanupRemovedR2Files(existing.images ?? [], project.images as string[]).catch(() => { })
    }
    if (brochureUrl !== undefined) {
      cleanupRemovedR2Files(
        existing.brochure_url ? [existing.brochure_url] : [],
        brochureUrl ? [brochureUrl] : []
      ).catch(() => { })
    }

    // Unit config R2 files — diff old vs new floor_plan + images per unit
    if (unitConfigs !== undefined) {
      const oldUnits: ExistingUnitFiles[] =
        (existing as { unit_configs?: ExistingUnitFiles[] | null }).unit_configs ?? []
      const oldFloorPlans = oldUnits.map((u) => u.floor_plan).filter((v): v is string => Boolean(v))
      const oldUnitImages = oldUnits.flatMap((u) => u.images ?? [])
      const newFloorPlans = (unitConfigs as IncomingUnitFiles[])
        .map((u) => u.floorPlan || u.floor_plan)
        .filter((v): v is string => Boolean(v))
      const newUnitImages = (unitConfigs as IncomingUnitFiles[])
        .flatMap((u) => u.images ?? [])
      cleanupRemovedR2Files(
        [...oldFloorPlans, ...oldUnitImages],
        [...newFloorPlans, ...newUnitImages]
      ).catch(() => { })
    }
  }
}

async function deleteR2UrlsAndLog(r2Urls: string[], context: string, projectId: string) {
  if (!r2Urls.length) return

  const results = await Promise.allSettled(r2Urls.map((url) => deleteFromR2(url)))
  let successCount = 0

  results.forEach((result, idx) => {
    const url = r2Urls[idx]
    if (result.status === 'rejected') {
      logger.error(`[${context}] Rejected promise deleting URL: ${url}`, { detail: result.reason })
      Sentry.captureException(new Error(`Failed to delete R2 URL: ${url}. Promise rejected.`), {
        extra: { url, reason: result.reason, context, projectId }
      })
    } else {
      const delRes = result.value
      if (delRes.success) {
        successCount++
      } else {
        logger.error(`[${context}] Failed to delete R2 URL: ${url}. Error:`, { detail: delRes.error })
        Sentry.captureException(new Error(`Failed to delete R2 URL: ${url}. R2 error.`), {
          extra: { url, error: delRes.error, context, projectId }
        })
      }
    }
  })

  logger.info(`[${context}] R2 cleanup: ${successCount}/${r2Urls.length} deleted for project ${projectId}`)
}

export async function adminDeleteProject(id: string): Promise<void> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Database not configured')

  // 1. Collect R2 URLs first
  const { data: project, error: fetchError } = await supabase
    .from('projects')
    .select('images, master_plan_images, floor_plan_images, brochure_url, unit_configs(floor_plan, images)')
    .eq('id', id)
    .single()
  if (fetchError || !project) throw new Error('Project not found')

  // 2. Delete the row. If this fails, STOP — do not touch storage.
  const { error: deleteError } = await supabase.from('projects').delete().eq('id', id)
  if (deleteError) {
    if (deleteError.code === '23503') {
      throw new Error('Cannot delete: this project has leads or other linked records. Unpublish it instead.')
    }
    throw new Error(`Delete failed: ${deleteError.message}`)
  }

  // 3. Only now clean up storage, after the response, so serverless doesn't freeze it
  const projectWithFiles = project as {
    images?: string[] | null
    master_plan_images?: string[] | null
    floor_plan_images?: string[] | null
    brochure_url?: string | null
    unit_configs?: Array<{ floor_plan?: string | null; images?: string[] | null }> | null
  }
  const r2Urls: string[] = [
    ...(projectWithFiles.images ?? []),
    ...(projectWithFiles.master_plan_images ?? []),
    ...(projectWithFiles.floor_plan_images ?? []),
    ...(projectWithFiles.brochure_url ? [projectWithFiles.brochure_url] : []),
    ...(projectWithFiles.unit_configs ?? [])
      .flatMap((u) => [u.floor_plan, ...(u.images ?? [])])
      .filter((v): v is string => Boolean(v)),
  ].filter((url) => url.startsWith('http'))

  after(async () => {
    try {
      await deleteR2UrlsAndLog(r2Urls, 'adminDeleteProject', id)
    } catch (err) {
      logger.error('[adminDeleteProject] R2 cleanup failed:', { detail: err })
      Sentry.captureException(err)
    }
  })
}

export async function adminTogglePublished(id: string, isPublished: boolean): Promise<void> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Database not configured')
  const { error } = await supabase
    .from('projects')
    // A manual publish/unpublish is explicit intent: drop any pending schedule so the
    // cron can never undo it (unpublish -> cron republish).
    .update({ is_published: isPublished, publish_at: null })
    .eq('id', id)
  if (error) throw new Error(`Toggle failed: ${error.message}`)
}

// React.cache() de-dupes repeated calls with the same args within a single
// request (metadata + page body no longer double-hit Supabase). The Redis
// cached() wrapper then de-dupes ACROSS requests/instances, same TTLs
// already used by app/api/projects/[slug]/route.ts.
export async function getProjectsByLocation(location: string): Promise<Project[]> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return []

  const { data: projects } = await supabase
    .from('projects_public')
    .select('*')
    .ilike('location', `%${location}%`)
    .eq('is_published', true)
    .order('construction_percent', { ascending: false })
    .limit(10)

  if (!projects?.length) return []

  const unitConfigMap = await fetchUnitConfigsByProjectIds(
    (projects as SupabaseProjectRow[]).map((project) => project.id)
  )

  return (projects as SupabaseProjectRow[]).map((project) =>
    mapProject(project, unitConfigMap.get(project.id) || [])
  )
}

export async function getProjectsForIntent(intent: {
  location?: string
  budget?: number
  bhk?: string
}): Promise<Project[]> {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return []

  let query = supabase
    .from('projects_public')
    .select('*')
    .eq('is_published', true)
    .order('construction_percent', { ascending: false })
    .limit(20)

  if (intent.location) {
    query = query.ilike('location', `%${intent.location}%`)
  }

  const { data: projects } = await query
  if (!projects?.length) return []

  const unitConfigMap = await fetchUnitConfigsByProjectIds(
    (projects as SupabaseProjectRow[]).map((project) => project.id)
  )

  let results = (projects as SupabaseProjectRow[]).map((project) =>
    mapProject(project, unitConfigMap.get(project.id) || [])
  )

  // Filter by budget if specified
  if (intent.budget && intent.budget > 0) {
    results = results.filter(p =>
      p.unitConfigs?.some(u => u.price <= intent.budget! * 1.2) // 20% buffer
    )
  }

  // Filter by BHK if specified
  if (intent.bhk) {
    const bhkTypes = intent.bhk.toLowerCase().split(',').map(s => s.trim())
    results = results.filter(p =>
      p.unitConfigs?.some(u => bhkTypes.some(b => bhkMatchLevel([u.type], [b]).level === 'exact'))
    )
  }

  return results.slice(0, 10)
}

export const getProjectBySlugCached = cache(async (slug: string) => {
  return cached(
    `projects:detail:${slug}`,
    5 * 60 * 1000,
    () => getProjectBySlug(slug),
    { staleWhileRevalidateMs: 10 * 60 * 1000 }
  )
})

export const getPublishedProjectsCached = cache(
  async (filters?: Parameters<typeof getPublishedProjects>[0]) => {
    const cacheKey = `projects:list:${JSON.stringify(filters ?? {})}`
    return cached(
      cacheKey,
      2 * 60 * 1000,
      () => getPublishedProjects(filters),
      { staleWhileRevalidateMs: 5 * 60 * 1000 }
    )
  }
)

export interface PublishedProjectReraMatch {
  slug: string
  name: string
  location: string
  path: string
}

async function buildPublishedProjectReraIndex(): Promise<Record<string, PublishedProjectReraMatch>> {
  const index: Record<string, PublishedProjectReraMatch> = {}

  const addEntry = (
    rawId: unknown,
    match: PublishedProjectReraMatch,
  ) => {
    if (typeof rawId !== 'string') return
    const extracted = extractReraIdsFromString(rawId)
    if (extracted.length > 0) {
      for (const normalized of extracted) {
        if (!index[normalized]) index[normalized] = match
      }
      return
    }
    const normalized = rawId.trim().toUpperCase()
    if (!normalized || normalized.length < 4) return
    if (!index[normalized]) index[normalized] = match
  }

  const supabase = createStaticSupabaseClient()
  if (!supabase) {
    if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') {
      for (const p of MOCK_PROJECTS) {
        if (!p.isPublished) continue
        const match: PublishedProjectReraMatch = {
          slug: p.slug,
          name: p.name,
          location: p.location,
          path: `/projects/${encodeURIComponent(p.slug)}`,
        }
        addEntry(p.reraId, match)
        for (const reg of p.reraRegistrations ?? []) {
          addEntry(reg?.reraId, match)
        }
      }
    }
    return index
  }

  const { data, error } = await supabase
    .from('projects_public')
    .select('slug, name, location, rera_id, rera_registrations')

  if (error || !data) return index

  for (const row of data as Array<{
    slug?: string | null
    name?: string | null
    location?: string | null
    rera_id?: string | null
    rera_registrations?: unknown
  }>) {
    if (!row.slug || !row.name) continue
    const match: PublishedProjectReraMatch = {
      slug: row.slug,
      name: row.name,
      location: row.location ?? '',
      path: `/projects/${encodeURIComponent(row.slug)}`,
    }
    addEntry(row.rera_id, match)
    if (Array.isArray(row.rera_registrations)) {
      for (const reg of row.rera_registrations) {
        if (reg && typeof reg === 'object' && 'reraId' in reg) {
          addEntry((reg as { reraId?: unknown }).reraId, match)
        }
      }
    }
  }

  return index
}

/**
 * Looks up whether a published Propcinity project matches the given Maharashtra RERA ID
 * (checking both primary `rera_id` and multi-phase `rera_registrations`).
 * Cookie-free and cached so it can be called safely from public APIs and server pages.
 */
export async function findPublishedProjectByReraId(
  rawReraId: string,
): Promise<PublishedProjectReraMatch | null> {
  const normalized = rawReraId.trim().toUpperCase()
  if (!normalized || normalized.length < 4) return null

  const index = await cached(
    'projects:rera-index',
    5 * 60 * 1000,
    buildPublishedProjectReraIndex,
    { staleWhileRevalidateMs: 60 * 60 * 1000 },
  )

  return index[normalized] ?? null
}