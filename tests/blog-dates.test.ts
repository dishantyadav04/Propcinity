import { describe, expect, it } from 'vitest'
import { resolveBlogDates } from '@/lib/blog-dates'

const publishedAt = '2026-11-01T09:00:00.000Z'
const scheduledAt = '2026-12-01T09:00:00.000Z'

describe('resolveBlogDates', () => {
  it('keeps the existing published date when editing a published post', () => {
    const dates = resolveBlogDates({
      status: 'published',
      publishedAt: undefined,
      existingPublishedAt: publishedAt,
    })
    expect(dates.published_at).toBe(publishedAt)
  })

  it('uses now for the first publish when no date exists', () => {
    const dates = resolveBlogDates({ status: 'published', existingPublishedAt: null })
    expect(Number.isNaN(Date.parse(dates.published_at as string))).toBe(false)
  })

  it('requires a scheduled date and clears it when the post is not scheduled', () => {
    expect(resolveBlogDates({ status: 'scheduled', scheduledAt: null }).scheduled_at).toBeNull()
    expect(resolveBlogDates({ status: 'scheduled', scheduledAt }).scheduled_at).toBe(scheduledAt)
    expect(resolveBlogDates({ status: 'draft', scheduledAt }).scheduled_at).toBeNull()
  })

  it('keeps published history when moving back to draft but clears the schedule', () => {
    const dates = resolveBlogDates({
      status: 'draft',
      scheduledAt,
      existingPublishedAt: publishedAt,
    })
    expect(dates.published_at).toBe(publishedAt)
    expect(dates.scheduled_at).toBeNull()
  })
})
