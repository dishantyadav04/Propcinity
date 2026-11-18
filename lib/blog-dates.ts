export function resolveBlogDates(input: {
  status: 'draft' | 'published' | 'scheduled'
  publishedAt?: string | null
  scheduledAt?: string | null
  existingPublishedAt?: string | null
}) {
  const now = new Date().toISOString()
  const published_at =
    input.status === 'published'
      ? (input.publishedAt ?? input.existingPublishedAt ?? now)
      : (input.existingPublishedAt ?? null) // keep history when moving to draft
  const scheduled_at = input.status === 'scheduled' ? (input.scheduledAt ?? null) : null
  return { published_at, scheduled_at }
}
