/**
 * Scheduled publishing helpers for projects.
 *
 * A future `publish_at` keeps a project hidden when saved via the project form.
 * A manual toggle (list page) goes live/offline immediately and clears `publish_at`.
 * The daily cron flips `is_published` once the date passes and clears `publish_at`.
 */
export function isPublishScheduled(
  publishAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!publishAt) return false
  const time = new Date(publishAt).getTime()
  return Number.isFinite(time) && time > now.getTime()
}

/** Should this save go live now, or stay hidden until the scheduled date? */
export function resolvePublishedFlag({
  publish,
  publishAt,
  now = new Date(),
}: {
  publish: boolean
  publishAt?: string | null
  now?: Date
}): boolean {
  return publish && !isPublishScheduled(publishAt, now)
}
