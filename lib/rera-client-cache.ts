'use client'

import type { ReraProjectDossier } from '@/lib/rera/types'
import { normalizeReraId } from '@/lib/rera/capture-format'

const STORAGE_KEY = 'propcinity_rera_dossiers_v1'
const CLIENT_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours in browser/webapp cache
const PARTIAL_CLIENT_TTL_MS = 30 * 60 * 1000 // 30 minutes for partial summaries
const MAX_STORED_ENTRIES = 25

interface StoredClientEntry {
  dossier: ReraProjectDossier
  storedAt: number
  lastAccessedAt: number
}

// Tier 1: fast in-memory cache for zero-latency SPA navigation
const memoryCache = new Map<string, StoredClientEntry>()

// Tier 2: in-flight deduplication so concurrent mounts/clicks only fire once per RERA ID
const inFlightLiveLookups = new Map<string, Promise<ReraProjectDossier>>()

let hydratedFromStorage = false

function isEntryFresh(entry: StoredClientEntry, now = Date.now()): boolean {
  const ttl =
    entry.dossier.fieldCompleteness === 'partial' ? PARTIAL_CLIENT_TTL_MS : CLIENT_TTL_MS
  return now - entry.storedAt < ttl
}

function hydrateOnce(): void {
  if (hydratedFromStorage || typeof window === 'undefined') return
  hydratedFromStorage = true
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, StoredClientEntry>
    if (!parsed || typeof parsed !== 'object') return
    const now = Date.now()
    for (const [key, entry] of Object.entries(parsed)) {
      if (
        entry &&
        typeof entry === 'object' &&
        entry.dossier &&
        typeof entry.storedAt === 'number' &&
        isEntryFresh(entry, now)
      ) {
        memoryCache.set(key, entry)
      }
    }
  } catch {
    // Corrupted or blocked storage — fall back to memory cache only.
  }
}

function persistToStorage(): void {
  if (typeof window === 'undefined') return
  try {
    const now = Date.now()
    const freshEntries = Array.from(memoryCache.entries())
      .filter(([, entry]) => isEntryFresh(entry, now))
      .sort((a, b) => b[1].lastAccessedAt - a[1].lastAccessedAt)
      .slice(0, MAX_STORED_ENTRIES)

    // Keep memory cache bounded to the same cap
    memoryCache.clear()
    const serializedObj: Record<string, StoredClientEntry> = {}
    for (const [key, entry] of freshEntries) {
      memoryCache.set(key, entry)
      serializedObj[key] = entry
    }

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializedObj))
  } catch {
    // QuotaExceededError or private mode — trim aggressively once, otherwise ignore.
    try {
      const top = Array.from(memoryCache.entries())
        .sort((a, b) => b[1].lastAccessedAt - a[1].lastAccessedAt)
        .slice(0, 8)
      const trimmed: Record<string, StoredClientEntry> = {}
      for (const [key, entry] of top) trimmed[key] = entry
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
    } catch {
      // Storage unavailable; memory cache still works for this session.
    }
  }
}

export function getCachedReraDossier(rawId: string): ReraProjectDossier | null {
  hydrateOnce()
  const id = normalizeReraId(rawId)
  if (!id) return null
  const entry = memoryCache.get(id)
  if (!entry) return null
  if (!isEntryFresh(entry)) {
    memoryCache.delete(id)
    return null
  }
  entry.lastAccessedAt = Date.now()
  return entry.dossier
}

export function getCachedReraDossiers(rawIds: string[]): Record<string, ReraProjectDossier> {
  hydrateOnce()
  const out: Record<string, ReraProjectDossier> = {}
  for (const rawId of rawIds) {
    const id = normalizeReraId(rawId)
    if (!id) continue
    const dossier = getCachedReraDossier(id)
    if (dossier) out[id] = dossier
  }
  return out
}

export function setCachedReraDossier(rawId: string, dossier: ReraProjectDossier): void {
  hydrateOnce()
  const id = normalizeReraId(rawId) ?? normalizeReraId(dossier.reraId)
  if (!id) return
  const now = Date.now()
  memoryCache.set(id, {
    dossier,
    storedAt: now,
    lastAccessedAt: now,
  })
  persistToStorage()
}

export function setCachedReraDossiers(map: Record<string, ReraProjectDossier>): void {
  hydrateOnce()
  const entries = Object.entries(map)
  if (entries.length === 0) return
  const now = Date.now()
  let wrote = false
  for (const [rawId, dossier] of entries) {
    const id = normalizeReraId(rawId) ?? normalizeReraId(dossier.reraId)
    if (!id || !dossier) continue
    memoryCache.set(id, {
      dossier,
      storedAt: now,
      lastAccessedAt: now,
    })
    wrote = true
  }
  if (wrote) persistToStorage()
}

/**
 * Fetches a MahaRERA dossier live via `/api/lookup` (which also persists it into
 * Supabase + Redis for all users), deduplicating concurrent in-flight requests and
 * storing the result in the client/webapp cache.
 *
 * Pass `{ refresh: true }` when a website property page detects a stored dossier
 * that is >= 1 day old so the server refreshes MahaRERA and updates Supabase.
 */
export async function fetchAndCacheLiveReraDossier(
  rawId: string,
  options: { refresh?: boolean } = {},
): Promise<ReraProjectDossier> {
  const id = normalizeReraId(rawId)
  if (!id) throw new Error('Invalid RERA ID')

  const refresh = Boolean(options.refresh)
  if (!refresh) {
    const cached = getCachedReraDossier(id)
    if (cached && cached.fieldCompleteness !== 'partial') return cached
  }

  const flightKey = `${refresh ? 'refresh:' : ''}${id}`
  const existing = inFlightLiveLookups.get(flightKey)
  if (existing) return existing

  const promise = (async () => {
    const url = `/api/lookup?q=${encodeURIComponent(id)}${refresh ? '&refresh=1' : ''}`
    const res = await fetch(url)
    const data = (await res.json().catch(() => null)) as
      | { project?: ReraProjectDossier; message?: string; error?: string }
      | null
    if (!res.ok || !data?.project) {
      throw new Error(data?.message || 'Live MahaRERA lookup is temporarily unavailable.')
    }
    setCachedReraDossier(id, data.project)
    return data.project
  })().finally(() => {
    inFlightLiveLookups.delete(flightKey)
  })

  inFlightLiveLookups.set(flightKey, promise)
  return promise
}

/** Test-only reset helper. */
export function _resetReraClientCacheForTests(): void {
  memoryCache.clear()
  inFlightLiveLookups.clear()
  hydratedFromStorage = false
}
