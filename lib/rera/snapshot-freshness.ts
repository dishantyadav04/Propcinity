/**
 * How long a stored MahaRERA snapshot is served as-is before the app tries to refresh it
 * live. Kept in a client-safe module so the UI can show/trigger refreshes on the same schedule.
 */
export const SNAPSHOT_TTL_HOURS = 6
export const SNAPSHOT_TTL_MS = SNAPSHOT_TTL_HOURS * 60 * 60 * 1000

export function isSnapshotFresh(
  lastSyncedAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!lastSyncedAt) return false
  const parsed = Date.parse(lastSyncedAt)
  if (!Number.isFinite(parsed)) return false
  return now - parsed < SNAPSHOT_TTL_MS
}
