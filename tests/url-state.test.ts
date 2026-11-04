import { describe, expect, it } from 'vitest'
import { mergeUrlState } from '@/lib/url-state'

const DEFAULTS = { view: 'today', sort: 'priority', page: '1' }

describe('mergeUrlState', () => {
  it('drops values equal to the defaults', () => {
    const next = mergeUrlState(new URLSearchParams(''), DEFAULTS, { sort: 'priority', view: 'today' })
    expect(next.toString()).toBe('')
  })

  it('writes non-default values', () => {
    const next = mergeUrlState(new URLSearchParams(''), DEFAULTS, { sort: 'newest' })
    expect(next.get('sort')).toBe('newest')
  })

  it('resets paging when a filter changes', () => {
    const next = mergeUrlState(new URLSearchParams('page=4&search=rahul'), DEFAULTS, { search: 'amit' })
    expect(next.get('page')).toBeNull()
    expect(next.get('search')).toBe('amit')
  })

  it('keeps paging when page itself is patched', () => {
    const next = mergeUrlState(new URLSearchParams('page=4'), DEFAULTS, { page: '5' })
    expect(next.get('page')).toBe('5')
  })

  it('removes a value when patched with undefined or an empty string', () => {
    const next = mergeUrlState(new URLSearchParams('search=x&intent=hot'), DEFAULTS, { search: '', intent: undefined })
    expect(next.get('search')).toBeNull()
    expect(next.get('intent')).toBeNull()
  })
})
