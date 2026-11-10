/**
 * Scheduled publishing helpers for projects.
 *
 * A future `publish_at` keeps a project hidden, even if the admin clicks
 * "Publish": the daily cron flips `is_published` once the date passes.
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
