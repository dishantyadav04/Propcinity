// Client-side lookup cache for the public RERA dossier portal. Mirrors the server's
// snapshot freshness rules so repeat lookups in the same tab are instant without showing
// stale data: full dossiers stay fresh 6h, partial directory summaries 30m.
// Kept in memory (not localStorage) so potentially large dossiers do not hit storage quotas.

import type { ProjectDossier } from '@/lib/rera/types'
import { parseMahaReraNumber, parseMahaReraViewId } from '@/lib/rera/rera-id'
import { isSnapshotFresh } from '@/lib/rera/snapshot-freshness'

export interface PortalLookupPayload {
  source?: string
  project?: ProjectDossier
  propcinityProject?: unknown
  matches?: Array<{ reraId: string; name: string; promoter: string; district: string }>
  endpointCount?: number
  plannedCount?: number
  failedCount?: number
}

interface PortalCacheEntry {
  data: PortalLookupPayload
  storedAt: number
}

const MAX_ENTRIES = 32
const cache = new Map<string, PortalCacheEntry>()

export function normalizePortalLookupQuery(rawQuery: string): string {
  const trimmed = rawQuery.trim()
  const reraId = parseMahaReraNumber(trimmed)
  if (reraId) return `id:${reraId}`
  const viewId = parseMahaReraViewId(trimmed)
  if (viewId !== null) return `view:${viewId}`
  return `q:${trimmed.toLowerCase().replace(/\s+/g, ' ')}`
}

function touch(key: string, entry: PortalCacheEntry): void {
  cache.delete(key)
  cache.set(key, entry)
}

export function getPortalLookupCache(rawQuery: string): PortalLookupPayload | null {
  const key = normalizePortalLookupQuery(rawQuery)
  const entry = cache.get(key)
  if (!entry) return null
  const project = entry.data.project
  if (!project || !isSnapshotFresh(project.lastSyncedAt, Date.now(), project.fieldCompleteness)) {
    cache.delete(key)
    return null
  }
  touch(key, entry)
  return entry.data
}

export function putPortalLookupCache(rawQuery: string, payload: PortalLookupPayload): void {
  const project = payload.project
  if (!project) return
  if (!isSnapshotFresh(project.lastSyncedAt, Date.now(), project.fieldCompleteness)) return

  const reraId = project.reraId.trim().toUpperCase()
  const keys = new Set<string>([normalizePortalLookupQuery(rawQuery), `id:${reraId}`])
  if (project.mahareraViewId > 0) keys.add(`view:${project.mahareraViewId}`)

  const entry: PortalCacheEntry = { data: payload, storedAt: Date.now() }
  for (const key of keys) touch(key, entry)

  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

export function clearPortalLookupCache(): void {
  cache.clear()
}
