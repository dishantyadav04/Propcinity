import { after } from 'next/server'
import { normalizeReraId } from '@/lib/rera/capture-format'
import { lookupFullProject } from '@/lib/rera/maharera-live'
import { getReraDossier } from '@/services/rera-dossiers'
import { isSnapshotFresh } from '@/lib/rera/snapshot-freshness'

/**
 * Extracts all valid normalized MahaRERA IDs from a project payload (`rera_id`
 * and `rera_registrations`).
 */
export function extractProjectReraIds(input: {
  rera_id?: string | null
  rera_registrations?: Array<{ reraId?: string | null; rera_id?: string | null }> | unknown[] | null
}): string[] {
  const ids = new Set<string>()
  const primary = normalizeReraId(input.rera_id ?? '')
  if (primary) ids.add(primary)

  if (Array.isArray(input.rera_registrations)) {
    for (const entry of input.rera_registrations) {
      if (!entry || typeof entry !== 'object') continue
      const row = entry as { reraId?: unknown; rera_id?: unknown }
      const candidate =
        typeof row.reraId === 'string'
          ? row.reraId
          : typeof row.rera_id === 'string'
            ? row.rera_id
            : ''
      const normalized = normalizeReraId(candidate)
      if (normalized) ids.add(normalized)
    }
  }
  return Array.from(ids).slice(0, 6)
}

/**
 * Schedules a non-blocking background MahaRERA pre-warm via Next.js `after()`.
 * Skips RERA IDs that already have a fresh stored dossier (unless `refreshIfStale`
 * is true and the snapshot is stale). Safe to call from API routes — never delays
 * the HTTP response and never throws if called outside a request scope (e.g. tests).
 */
export function scheduleReraPrewarm(
  rawIds: string[],
  options: { refreshStale?: boolean } = {},
): void {
  if (process.env.NODE_ENV === 'test') return

  const uniqueIds = Array.from(
    new Set(rawIds.map((id) => normalizeReraId(id)).filter((id): id is string => id !== null)),
  ).slice(0, 6)

  if (uniqueIds.length === 0) return

  const run = async () => {
    for (const reraId of uniqueIds) {
      try {
        const stored = await getReraDossier(reraId)
        if (stored && isSnapshotFresh(stored.lastSyncedAt, Date.now(), stored.fieldCompleteness)) {
          continue
        }
        if (stored && !options.refreshStale) continue
        await lookupFullProject(reraId, {
          refresh: Boolean(stored),
          storedFallback: stored,
        })
      } catch (error) {
        console.warn(
          `[rera-prewarm] background sync skipped for ${reraId}:`,
          error instanceof Error ? error.message : error,
        )
      }
    }
  }

  try {
    after(run)
  } catch {
    // Outside a Next.js request scope (e.g. unit test invoking route directly) — skip.
  }
}
