import { after } from 'next/server'
import { extractReraIdsFromString, normalizeReraId } from '@/lib/rera/capture-format'
import { lookupFullProject } from '@/lib/rera/maharera-live'
import { getReraDossier } from '@/services/rera-dossiers'
import { isWebsiteProjectReraFresh } from '@/lib/rera/snapshot-freshness'
import { enqueueJob, processPendingJobs } from '@/lib/job-queue'
import { ensureJobHandlersRegistered, JOB_TYPES } from '@/lib/jobs/handlers'
import { logger } from '@/lib/logger'

/**
 * Extracts all valid normalized MahaRERA IDs from a project payload (`rera_id`
 * and `rera_registrations`).
 */
export function extractProjectReraIds(input: {
  rera_id?: string | null
  rera_registrations?: Array<{ reraId?: string | null; rera_id?: string | null }> | unknown[] | null
}): string[] {
  const ids = new Set<string>()
  for (const norm of extractReraIdsFromString(input.rera_id)) {
    ids.add(norm)
  }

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
      for (const norm of extractReraIdsFromString(candidate)) {
        ids.add(norm)
      }
    }
  }
  return Array.from(ids).slice(0, 6)
}

/**
 * Schedules durable, failure-isolated background MahaRERA pre-warming.
 * Enqueues each RERA ID into `background_jobs` (deduplicated per ID) and triggers an
 * immediate best-effort drain in Next.js `after()`. If MahaRERA fails or times out,
 * the durable queue retries with exponential backoff and moves persistent failures to DLQ.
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
    let anyQueued = false
    for (const reraId of uniqueIds) {
      try {
        const res = await enqueueJob({
          jobType: JOB_TYPES.RERA_REFRESH_DOSSIER,
          payload: { reraId, refreshStale: Boolean(options.refreshStale) },
          dedupeKey: `rera-refresh:${reraId}`,
          maxAttempts: 4,
        })
        if (res.queued) {
          anyQueued = true
          continue
        }
        // Fallback when background_jobs table is not yet provisioned
        const stored = await getReraDossier(reraId)
        if (
          stored &&
          isWebsiteProjectReraFresh(stored.lastSyncedAt, Date.now(), stored.fieldCompleteness)
        ) {
          continue
        }
        if (stored && !options.refreshStale) continue
        await lookupFullProject(reraId, {
          refresh: Boolean(stored),
          storedFallback: stored,
        })
      } catch (error) {
        logger.warn('[rera-prewarm] background sync skipped', {
          reraId,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }

    if (anyQueued) {
      ensureJobHandlersRegistered()
      await processPendingJobs({
        limit: uniqueIds.length,
        jobTypes: [JOB_TYPES.RERA_REFRESH_DOSSIER],
      })
    }
  }

  try {
    after(run)
  } catch {
    // Outside a Next.js request scope (e.g. unit test invoking route directly) — skip.
  }
}
