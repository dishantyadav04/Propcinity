import { createAdminSupabaseClient, createStaticSupabaseClient } from '@/lib/supabase-server'
import { cached } from '@/lib/server-cache'
import type { ChangelogEvent, ReraProjectDossier } from '@/lib/rera/types'
import {
  averageConstructionPct,
  captureToDossier,
  daysSinceSync,
  isReraStale,
  normalizeReraId,
  type CaptureEnvelope,
} from '@/lib/rera/capture-format'
import { changesToEvents, diffDossiers, mergeChangelogEvents } from '@/lib/rera/snapshot-diff'

const DOSSIER_TTL_MS = 5 * 60 * 1000
const DOSSIER_SWR_MS = 60 * 60 * 1000

export interface ReraAdminProjectLink {
  id: string
  slug: string
  name: string
  isPublished: boolean
}

export interface ReraAdminRow {
  reraId: string
  projects: ReraAdminProjectLink[]
  hasDossier: boolean
  projectName: string | null
  status: string | null
  revisedCompletionDate: string | null
  totalUnits: number | null
  soldUnits: number | null
  complaintsCount: number
  litigationsCount: number
  constructionPct: number | null
  snapshotCount: number
  capturedAt: string | null
  daysSinceSync: number | null
  isDueForRefresh: boolean
  officialUrl: string | null
}

export interface ReraIngestResult {
  reraId: string
  projectName: string
  status: 'promoted' | 'archived_older'
  changesCount: number
  snapshotCount: number
  capturedAt: string
}

function hydrateDossierRow(row: Record<string, unknown>): ReraProjectDossier | null {
  const rawDossier = row.dossier
  if (!rawDossier || typeof rawDossier !== 'object') return null
  const dossier = rawDossier as ReraProjectDossier
  const changelog = Array.isArray(row.changelog)
    ? (row.changelog as ChangelogEvent[])
    : Array.isArray(dossier.changelog)
      ? dossier.changelog
      : []

  return {
    ...dossier,
    reraId: String(row.rera_id ?? dossier.reraId).toUpperCase(),
    lastSyncedAt: typeof row.captured_at === 'string' ? row.captured_at : dossier.lastSyncedAt,
    changelog,
    isSampleData: false,
  }
}

// ─── PUBLIC READS (cookie-free static client + RLS) ──────────────────────────

async function fetchReraDossierRaw(reraId: string): Promise<ReraProjectDossier | null> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('rera_dossiers')
    .select('rera_id, dossier, changelog, captured_at')
    .eq('rera_id', reraId)
    .maybeSingle()

  if (error) {
    // Gracefully return null if the migration has not been applied yet on this environment.
    if (error.code === '42P01' || error.code === 'PGRST205') return null
    throw error
  }
  if (!data) return null
  return hydrateDossierRow(data as Record<string, unknown>)
}

export async function getReraDossier(rawId: string): Promise<ReraProjectDossier | null> {
  const reraId = normalizeReraId(rawId)
  if (!reraId) return null

  return cached(
    `rera:dossier:${reraId}`,
    DOSSIER_TTL_MS,
    () => fetchReraDossierRaw(reraId),
    { staleWhileRevalidateMs: DOSSIER_SWR_MS },
  )
}

export async function getReraDossiersByIds(
  rawIds: string[],
): Promise<Record<string, ReraProjectDossier>> {
  const uniqueIds = Array.from(
    new Set(
      rawIds
        .map((id) => normalizeReraId(id))
        .filter((id): id is string => id !== null),
    ),
  ).slice(0, 12)

  if (uniqueIds.length === 0) return {}

  const entries = await Promise.all(
    uniqueIds.map(async (id) => [id, await getReraDossier(id)] as const),
  )

  const result: Record<string, ReraProjectDossier> = {}
  for (const [id, dossier] of entries) {
    if (dossier) result[id] = dossier
  }
  return result
}

/**
 * Searches stored dossiers by RERA ID, MahaRERA view URL/ID, project name, promoter or builder
 * brand. Returns full hydrated dossiers ordered by freshest capture (max 10).
 */
export async function searchReraDossiers(query: string): Promise<ReraProjectDossier[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const exact = await getReraDossier(trimmed)
  if (exact) return [exact]

  const supabase = createStaticSupabaseClient()
  if (!supabase) return []

  const viewIdMatch = trimmed.match(/\/public\/project\/view\/(\d+)/i)
  const viewId = viewIdMatch
    ? Number(viewIdMatch[1])
    : /^\d{4,}$/.test(trimmed)
      ? Number(trimmed)
      : null

  const selectIds = () =>
    supabase.from('rera_dossiers').select('rera_id').order('captured_at', { ascending: false }).limit(10)

  const loadIds = (rows: unknown[] | null): string[] =>
    (rows ?? [])
      .map((row) => normalizeReraId(String((row as { rera_id?: unknown }).rera_id ?? '')))
      .filter((id): id is string => id !== null)

  let ids: string[] = []

  if (viewId !== null) {
    const { data, error } = await selectIds().eq('maharera_view_id', viewId)
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') return []
      throw error
    }
    ids = loadIds(data)
  } else {
    const needle = trimmed.replace(/[\u0000-\u001f\u007f,"'()%_*\\]/g, ' ').replace(/\s+/g, ' ').trim()
    if (!needle) return []
    const pattern = `%${needle}%`
    const { data, error } = await selectIds().or(
      [
        `rera_id.ilike.${pattern}`,
        `project_name.ilike.${pattern}`,
        `dossier->>promoterRawName.ilike.${pattern}`,
        `dossier->>builderBrand.ilike.${pattern}`,
      ].join(','),
    )
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') return []
      // Older PostgREST builds may reject JSON-path filters inside `or()` — retry the
      // plain text columns rather than failing the whole public search.
      const fallback = await selectIds().or(
        [`rera_id.ilike.${pattern}`, `project_name.ilike.${pattern}`].join(','),
      )
      if (fallback.error) {
        if (fallback.error.code === '42P01' || fallback.error.code === 'PGRST205') return []
        throw fallback.error
      }
      ids = loadIds(fallback.data)
    } else {
      ids = loadIds(data)
    }
  }

  if (ids.length === 0) return []
  const dossiers = await getReraDossiersByIds(ids)
  return ids.map((id) => dossiers[id]).filter((d): d is ReraProjectDossier => Boolean(d))
}

export interface RecentReraDossierItem {
  reraId: string
  projectName: string
  status: string | null
  revisedCompletionDate: string | null
  capturedAt: string | null
}

/**
 * Lists recently synced public RERA dossiers for quick discovery on the `/rera` page.
 */
export async function listRecentReraDossiers(limit = 6): Promise<RecentReraDossierItem[]> {
  return cached(
    `rera:dossiers:list`,
    DOSSIER_TTL_MS,
    async () => {
      const supabase = createStaticSupabaseClient()
      if (!supabase) return []

      const { data, error } = await supabase
        .from('rera_dossiers')
        .select('rera_id, project_name, status, revised_completion_date, captured_at')
        .order('captured_at', { ascending: false })
        .limit(Math.max(1, Math.min(limit, 24)))

      if (error || !data) return []

      return (data as Array<Record<string, unknown>>)
        .map((row) => ({
          reraId: String(row.rera_id ?? '').toUpperCase(),
          projectName: String(row.project_name ?? row.rera_id ?? ''),
          status: typeof row.status === 'string' ? row.status : null,
          revisedCompletionDate:
            typeof row.revised_completion_date === 'string' ? row.revised_completion_date : null,
          capturedAt: typeof row.captured_at === 'string' ? row.captured_at : null,
        }))
        .filter((item) => Boolean(item.reraId))
    },
    { staleWhileRevalidateMs: DOSSIER_SWR_MS },
  )
}

// ─── ADMIN READS & WRITES (service role) ─────────────────────────────────────

function requireAdminClient() {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase admin client unavailable')
  return supabase
}

function extractProjectReraIds(row: Record<string, unknown>): string[] {
  const ids = new Set<string>()
  if (typeof row.rera_id === 'string') {
    const norm = normalizeReraId(row.rera_id)
    if (norm) ids.add(norm)
  }
  if (Array.isArray(row.rera_registrations)) {
    for (const reg of row.rera_registrations) {
      if (reg && typeof reg === 'object' && 'reraId' in reg) {
        const norm = normalizeReraId(String((reg as { reraId?: unknown }).reraId ?? ''))
        if (norm) ids.add(norm)
      }
    }
  }
  return Array.from(ids)
}

export async function adminListReraStatus(): Promise<{
  rows: ReraAdminRow[]
  summary: {
    totalTracked: number
    freshCount: number
    dueCount: number
    missingCount: number
  }
}> {
  const supabase = requireAdminClient()

  const [{ data: projectRows, error: projectErr }, { data: dossierRows, error: dossierErr }] =
    await Promise.all([
      supabase
        .from('projects')
        .select('id, slug, name, rera_id, rera_registrations, is_published')
        .order('name', { ascending: true }),
      supabase
        .from('rera_dossiers')
        .select(
          'rera_id, project_name, status, revised_completion_date, total_units, sold_units, complaints_count, litigations_count, construction_pct, snapshot_count, captured_at, official_url',
        )
        .order('captured_at', { ascending: false }),
    ])

  if (projectErr) throw new Error(projectErr.message)
  if (dossierErr && dossierErr.code !== '42P01' && dossierErr.code !== 'PGRST205') {
    throw new Error(dossierErr.message)
  }

  const projectsByRera = new Map<string, ReraAdminProjectLink[]>()
  for (const raw of (projectRows ?? []) as Record<string, unknown>[]) {
    const link: ReraAdminProjectLink = {
      id: String(raw.id),
      slug: String(raw.slug),
      name: String(raw.name),
      isPublished: Boolean(raw.is_published),
    }
    for (const reraId of extractProjectReraIds(raw)) {
      const list = projectsByRera.get(reraId) ?? []
      if (!list.some((item) => item.id === link.id)) list.push(link)
      projectsByRera.set(reraId, list)
    }
  }

  const dossiersByRera = new Map<string, Record<string, unknown>>()
  for (const row of (dossierRows ?? []) as Record<string, unknown>[]) {
    const id = normalizeReraId(String(row.rera_id ?? ''))
    if (id) dossiersByRera.set(id, row)
  }

  const allIds = Array.from(new Set([...projectsByRera.keys(), ...dossiersByRera.keys()]))
  const now = new Date()

  const rows: ReraAdminRow[] = allIds.map((reraId) => {
    const d = dossiersByRera.get(reraId)
    const capturedAt = typeof d?.captured_at === 'string' ? d.captured_at : null
    const hasDossier = Boolean(d)
    const due = hasDossier ? isReraStale(capturedAt, now, 7) : true

    return {
      reraId,
      projects: projectsByRera.get(reraId) ?? [],
      hasDossier,
      projectName: typeof d?.project_name === 'string' ? d.project_name : null,
      status: typeof d?.status === 'string' ? d.status : null,
      revisedCompletionDate:
        typeof d?.revised_completion_date === 'string' ? d.revised_completion_date : null,
      totalUnits: typeof d?.total_units === 'number' ? d.total_units : null,
      soldUnits: typeof d?.sold_units === 'number' ? d.sold_units : null,
      complaintsCount: Number(d?.complaints_count ?? 0),
      litigationsCount: Number(d?.litigations_count ?? 0),
      constructionPct:
        d?.construction_pct != null && Number.isFinite(Number(d.construction_pct))
          ? Number(d.construction_pct)
          : null,
      snapshotCount: Number(d?.snapshot_count ?? 0),
      capturedAt,
      daysSinceSync: daysSinceSync(capturedAt, now),
      isDueForRefresh: due,
      officialUrl: typeof d?.official_url === 'string' ? d.official_url : null,
    }
  })

  // Sort: missing or due-for-refresh first (with linked projects prioritized), then freshest.
  rows.sort((a, b) => {
    const aScore = (a.hasDossier ? (a.isDueForRefresh ? 1 : 2) : 0)
    const bScore = (b.hasDossier ? (b.isDueForRefresh ? 1 : 2) : 0)
    if (aScore !== bScore) return aScore - bScore
    if (a.projects.length !== b.projects.length) return b.projects.length - a.projects.length
    return a.reraId.localeCompare(b.reraId)
  })

  const missingCount = rows.filter((r) => !r.hasDossier).length
  const dueCount = rows.filter((r) => r.hasDossier && r.isDueForRefresh).length
  const freshCount = rows.filter((r) => r.hasDossier && !r.isDueForRefresh).length

  return {
    rows,
    summary: {
      totalTracked: rows.length,
      freshCount,
      dueCount,
      missingCount,
    },
  }
}

export async function adminSaveReraDossier(
  incomingDossier: ReraProjectDossier,
  options: {
    capturedAt?: string
    source: 'manual-capture' | 'vendor-feed' | 'admin-upload'
    rawEnvelope?: Record<string, unknown> | null
  },
): Promise<ReraIngestResult> {
  const supabase = requireAdminClient()
  const reraId = incomingDossier.reraId.trim().toUpperCase()
  const capturedAt = options.capturedAt ?? incomingDossier.lastSyncedAt ?? new Date().toISOString()

  const { data: existingRow, error: existingErr } = await supabase
    .from('rera_dossiers')
    .select('rera_id, dossier, changelog, captured_at, snapshot_count')
    .eq('rera_id', reraId)
    .maybeSingle()

  if (existingErr) throw new Error(existingErr.message)

  const existing = existingRow as Record<string, unknown> | null
  const existingDossier = existing ? hydrateDossierRow(existing) : null

  // Protect rich full MahaCRITI dossiers from being overwritten by thin public-directory cards.
  const dossierToStore: ReraProjectDossier =
    existingDossier &&
    existingDossier.fieldCompleteness === 'full' &&
    incomingDossier.fieldCompleteness === 'partial'
      ? {
          ...existingDossier,
          lastSyncedAt: capturedAt,
          officialMahaReraUrl:
            incomingDossier.officialMahaReraUrl || existingDossier.officialMahaReraUrl,
          mahareraViewId: incomingDossier.mahareraViewId || existingDossier.mahareraViewId,
        }
      : {
          ...incomingDossier,
          reraId,
          lastSyncedAt: capturedAt,
          isSampleData: false,
        }

  const existingCapturedMs =
    typeof existing?.captured_at === 'string' ? Date.parse(existing.captured_at) : Number.NaN
  const incomingCapturedMs = Date.parse(capturedAt)
  const isOlderThanCurrent =
    Number.isFinite(existingCapturedMs) &&
    Number.isFinite(incomingCapturedMs) &&
    incomingCapturedMs < existingCapturedMs

  if (isOlderThanCurrent && existing) {
    const { error: snapErr } = await supabase
      .from('rera_dossier_snapshots')
      .upsert(
        {
          rera_id: reraId,
          captured_at: capturedAt,
          source: options.source,
          dossier: dossierToStore,
          raw_envelope: options.rawEnvelope ?? null,
        },
        { onConflict: 'rera_id,captured_at' },
      )
    if (snapErr) throw new Error(snapErr.message)

    const { count } = await supabase
      .from('rera_dossier_snapshots')
      .select('id', { count: 'exact', head: true })
      .eq('rera_id', reraId)

    const nextCount = Math.max(Number(existing.snapshot_count ?? 1), count ?? 1)
    await supabase
      .from('rera_dossiers')
      .update({ snapshot_count: nextCount, updated_at: new Date().toISOString() })
      .eq('rera_id', reraId)

    return {
      reraId,
      projectName: dossierToStore.name || reraId,
      status: 'archived_older',
      changesCount: 0,
      snapshotCount: nextCount,
      capturedAt,
    }
  }

  let newEvents: ChangelogEvent[] = []
  let mergedChangelog: ChangelogEvent[] = dossierToStore.changelog ?? []

  if (existingDossier) {
    const detected = diffDossiers(existingDossier, dossierToStore)
    newEvents = changesToEvents(detected, reraId, capturedAt)
    mergedChangelog = mergeChangelogEvents(
      [...newEvents, ...(dossierToStore.changelog ?? [])],
      existingDossier.changelog ?? [],
    )
    dossierToStore.trackingSince =
      existingDossier.trackingSince ?? existingDossier.lastSyncedAt ?? capturedAt
  } else {
    dossierToStore.trackingSince = capturedAt
  }

  dossierToStore.changelog = mergedChangelog

  const { count: existingSnapCount } = await supabase
    .from('rera_dossier_snapshots')
    .select('id', { count: 'exact', head: true })
    .eq('rera_id', reraId)

  const estimatedSnapshotCount = Math.max(1, (existingSnapCount ?? 0) + 1)

  const upsertPayload = {
    rera_id: reraId,
    maharera_view_id: dossierToStore.mahareraViewId || null,
    project_name: dossierToStore.name || null,
    status: dossierToStore.status,
    registration_date: dossierToStore.registrationDate || null,
    original_completion_date: dossierToStore.originalCompletionDate || null,
    revised_completion_date: dossierToStore.revisedCompletionDate || null,
    total_units: dossierToStore.totalUnits || 0,
    sold_units: dossierToStore.soldUnits || 0,
    complaints_count: dossierToStore.complaints.length,
    litigations_count: dossierToStore.litigations.length,
    construction_pct: averageConstructionPct(dossierToStore),
    tracking_tier: dossierToStore.trackingTier,
    source_label: dossierToStore.sourceLabel,
    official_url: dossierToStore.officialMahaReraUrl,
    dossier: dossierToStore,
    changelog: mergedChangelog,
    snapshot_count: estimatedSnapshotCount,
    captured_at: capturedAt,
    updated_at: new Date().toISOString(),
  }

  const { error: upsertErr } = await supabase
    .from('rera_dossiers')
    .upsert(upsertPayload, { onConflict: 'rera_id' })

  if (upsertErr) throw new Error(upsertErr.message)

  const { error: snapErr } = await supabase
    .from('rera_dossier_snapshots')
    .upsert(
      {
        rera_id: reraId,
        captured_at: capturedAt,
        source: options.source,
        dossier: dossierToStore,
        raw_envelope: options.rawEnvelope ?? null,
      },
      { onConflict: 'rera_id,captured_at' },
    )

  if (snapErr) throw new Error(snapErr.message)

  const { count: exactCount } = await supabase
    .from('rera_dossier_snapshots')
    .select('id', { count: 'exact', head: true })
    .eq('rera_id', reraId)

  const finalCount = Math.max(1, exactCount ?? estimatedSnapshotCount)
  if (finalCount !== estimatedSnapshotCount) {
    await supabase
      .from('rera_dossiers')
      .update({ snapshot_count: finalCount })
      .eq('rera_id', reraId)
  }

  return {
    reraId,
    projectName: dossierToStore.name || reraId,
    status: 'promoted',
    changesCount: newEvents.length,
    snapshotCount: finalCount,
    capturedAt,
  }
}

export async function adminIngestReraCapture(
  envelope: CaptureEnvelope,
): Promise<ReraIngestResult> {
  const incomingDossier = captureToDossier(envelope)
  return adminSaveReraDossier(incomingDossier, {
    capturedAt: envelope.capturedAt,
    source: envelope.source,
    rawEnvelope: envelope as unknown as Record<string, unknown>,
  })
}

export async function adminDeleteReraDossier(rawId: string): Promise<void> {
  const reraId = normalizeReraId(rawId)
  if (!reraId) throw new Error('Invalid RERA ID')
  const supabase = requireAdminClient()
  const { error } = await supabase.from('rera_dossiers').delete().eq('rera_id', reraId)
  if (error) throw new Error(error.message)
}
