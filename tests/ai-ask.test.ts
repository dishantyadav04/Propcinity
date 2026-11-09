import { describe, expect, it } from 'vitest'
import { makeCacheKey } from '@/lib/chat-cache'

describe('makeCacheKey', () => {
  it('is stable for identical questions', () => {
    expect(makeCacheKey('What is RERA?', 'general', 'u1')).toBe(
      makeCacheKey('  what is rera? ', 'general', 'u1')
    )
  })

  it('differs when user context differs', () => {
    const a = makeCacheKey('best project', 'general', 'u1', { location: 'Baner' })
    const b = makeCacheKey('best project', 'general', 'u1', { location: 'Wakad' })
    expect(a).not.toBe(b)
  })

  it('differs by project and user', () => {
    expect(makeCacheKey('q', 'p1', 'u1')).not.toBe(makeCacheKey('q', 'p2', 'u1'))
    expect(makeCacheKey('q', 'p1', 'u1')).not.toBe(makeCacheKey('q', 'p1', 'u2'))
  })

  it('uses a sha256 prefix, not a collision-prone integer hash', () => {
    expect(makeCacheKey('q', 'general', 'u1')).toMatch(/^chat_[0-9a-f]{32}$/)
  })
})
