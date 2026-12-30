// Shared cron pre-warming logic for due MahaRERA dossiers. Used by the dedicated
// /api/cron/refresh-rera route and by the existing daily publish-projects cron (keeps us
// within Vercel Hobby's two-cron limit while still warming a batch every day).

import * as Sentry from '@sentry/nextjs'
import { adminListReraStatus, type ReraAdminRow } from '@/services/rera-dossiers'
import { lookupFullProject } from '@/lib/rera/maharera-live'

export const RERA_CRON_DEFAULT_BATCH_SIZE = 4
export const RERA_CRON_DEFAULT_TIME_BUDGET_MS = 45_000

export interface ReraCronRefreshItem {
  reraId: string
  ok: boolean
  source?: string
  fieldCompleteness?: 'full' | 'partial'
  error?: string
}

export interface ReraCronRefreshSummary {
  due: number
  attempted: number
  succeeded: number
  failed: number
  skipped: number
  durationMs: number
  results: ReraCronRefreshItem[]
}

function prioritizeDueRows(rows: ReraAdminRow[]): ReraAdminRow[] {
  return [...rows].sort((a, b) => {
    const aPublished = a.projects.some((p) => p.isPublished) ? 1 : 0
    const bPublished = b.projects.some((p) => p.isPublished) ? 1 : 0
    if (aPublished !== bPublished) return bPublished - aPublished

    const aTime =
      a.capturedAt && Number.isFinite(Date.parse(a.capturedAt)) ? Date.parse(a.capturedAt) : 0
    const bTime =
      b.capturedAt && Number.isFinite(Date.parse(b.capturedAt)) ? Date.parse(b.capturedAt) : 0
    if (aTime !== bTime) return aTime - bTime

    if (a.projects.length !== b.projects.length) return b.projects.length - a.projects.length
    return a.reraId.localeCompare(b.reraId)
  })
}

export async function refreshDueReraDossiers(
  options: { batchSize?: number; timeBudgetMs?: number } = {},
): Promise<ReraCronRefreshSummary> {
  const startedAt = Date.now()
  const batchSize = Math.max(
    1,
    Math.min(10, Math.floor(options.batchSize ?? RERA_CRON_DEFAULT_BATCH_SIZE)),
  )
  const timeBudgetMs = options.timeBudgetMs ?? RERA_CRON_DEFAULT_TIME_BUDGET_MS

  const { rows } = await adminListReraStatus()
  const dueRows = prioritizeDueRows(rows.filter((row) => row.isDueForRefresh))
  const batch = dueRows.slice(0, batchSize)

  const results: ReraCronRefreshItem[] = []
  let succeeded = 0
  let failed = 0
  let skipped = 0

  for (let index = 0; index < batch.length; index += 1) {
    if (Date.now() - startedAt > timeBudgetMs) {
      skipped = batch.length - index
      break
    }
    const row = batch[index]
    try {
      const result = await lookupFullProject(row.reraId, { refresh: true, force: true })
      succeeded += 1
      results.push({
        reraId: row.reraId,
        ok: true,
        source: result.source,
        fieldCompleteness: result.project.fieldCompleteness ?? 'full',
      })
    } catch (error) {
      failed += 1
      const message = error instanceof Error ? error.message : 'Refresh failed'
      results.push({ reraId: row.reraId, ok: false, error: message })
      Sentry.captureException(error)
    }
  }

  return {
    due: dueRows.length,
    attempted: results.length,
    succeeded,
    failed,
    skipped,
    durationMs: Date.now() - startedAt,
    results,
  }
}
