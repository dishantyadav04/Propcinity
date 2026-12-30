/**
 * How long a stored MahaRERA snapshot is served as-is before the app tries to refresh it
 * live. Kept in a client-safe module so the UI can show/trigger refreshes on the same schedule.
 *
 * Full dossiers (all MahaRERA public API sections) stay fresh for 6 hours. Partial directory-only
 * summaries expire much sooner so they get upgraded by a full fetch once the public API recovers.
 */
export const SNAPSHOT_TTL_HOURS = 6
export const SNAPSHOT_TTL_MS = SNAPSHOT_TTL_HOURS * 60 * 60 * 1000
export const PARTIAL_SNAPSHOT_TTL_MINUTES = 30
export const PARTIAL_SNAPSHOT_TTL_MS = PARTIAL_SNAPSHOT_TTL_MINUTES * 60 * 1000

export function snapshotTtlMs(
  fieldCompleteness?: 'full' | 'partial' | null,
): number {
  return fieldCompleteness === 'partial' ? PARTIAL_SNAPSHOT_TTL_MS : SNAPSHOT_TTL_MS
}

export function isSnapshotFresh(
  lastSyncedAt: string | null | undefined,
  now: number = Date.now(),
  fieldCompleteness?: 'full' | 'partial' | null,
): boolean {
  if (!lastSyncedAt) return false
  const parsed = Date.parse(lastSyncedAt)
  if (!Number.isFinite(parsed)) return false
  return now - parsed < snapshotTtlMs(fieldCompleteness)
}
