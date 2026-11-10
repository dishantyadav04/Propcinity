import { describe, expect, it } from 'vitest'
import { isPublishScheduled, resolvePublishedFlag } from '@/lib/project-publish'

const now = new Date('2026-11-10T09:00:00.000Z')
const future = '2026-11-11T09:00:00.000Z'
const past = '2026-11-09T09:00:00.000Z'

describe('isPublishScheduled', () => {
  it('is true only for a valid future date', () => {
    expect(isPublishScheduled(future, now)).toBe(true)
    expect(isPublishScheduled(past, now)).toBe(false)
    expect(isPublishScheduled(null, now)).toBe(false)
    expect(isPublishScheduled('not-a-date', now)).toBe(false)
  })
})

describe('resolvePublishedFlag', () => {
  it('keeps a scheduled project hidden even when the admin clicks publish', () => {
    expect(resolvePublishedFlag({ publish: true, publishAt: future, now })).toBe(false)
  })

  it('publishes immediately without a schedule or once the date has passed', () => {
    expect(resolvePublishedFlag({ publish: true, publishAt: null, now })).toBe(true)
    expect(resolvePublishedFlag({ publish: true, publishAt: past, now })).toBe(true)
  })

  it('never publishes when the admin saves a draft', () => {
    expect(resolvePublishedFlag({ publish: false, publishAt: null, now })).toBe(false)
    expect(resolvePublishedFlag({ publish: false, publishAt: future, now })).toBe(false)
  })
})
