import { describe, expect, it } from 'vitest'
import { makeCacheKey } from '@/lib/chat-cache'
import {
  extractProjectSearchTerms,
  isRefusalAnswer,
  mergeServerMessages,
  sanitizeChatHistory,
} from '@/lib/ai-history'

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

describe('ai chat history sanitization & search helpers', () => {
  it('detects canned refusal replies', () => {
    expect(isRefusalAnswer('I can only help with Pune real estate questions.')).toBe(true)
    expect(isRefusalAnswer('  I can only help with questions about this specific property. ')).toBe(true)
    expect(isRefusalAnswer('VTP Volare is a residential project in Hinjewadi.')).toBe(false)
  })

  it('strips refused turns and their preceding user prompt so history never poisons follow-ups', () => {
    const cleaned = sanitizeChatHistory([
      { role: 'user', content: 'Best 3 BHK in Hinjewadi?' },
      { role: 'assistant', content: 'VTP Monarque and Godrej Greenfront are strong options.' },
      { role: 'user', content: 'What are names and list of users looking for property' },
      { role: 'assistant', content: 'I can only help with Pune real estate questions.' },
    ])

    expect(cleaned).toEqual([
      { role: 'user', content: 'Best 3 BHK in Hinjewadi?' },
      { role: 'assistant', content: 'VTP Monarque and Godrej Greenfront are strong options.' },
    ])
  })

  it('extracts project name bigrams and tokens from natural-language questions', () => {
    const terms = extractProjectSearchTerms('VTP volare tell me about its rera details')
    expect(terms).toContain('vtp volare')
    expect(terms).toContain('volare')
    expect(terms).toContain('vtp')
    expect(terms).not.toContain('tell')
    expect(terms).not.toContain('rera')
  })

  it('preserves locally attached referencedProjects and followUps when syncing server messages', () => {
    type TestMsg = {
      role: 'user' | 'assistant'
      content: string
      referencedProjects?: Array<{ id: string; name: string }>
      followUps?: string[]
    }
    const cards = [{ id: 'p1', name: 'VTP Monarque' }]
    const followUps = ['Compare VTP Monarque vs Godrej']
    const serverMsgs: TestMsg[] = [
      { role: 'user', content: 'Tell me about VTP Monarque' },
      { role: 'assistant', content: 'VTP Monarque is RERA registered.' },
    ]
    const localMsgs: TestMsg[] = [
      { role: 'user', content: 'Tell me about VTP Monarque' },
      {
        role: 'assistant',
        content: 'VTP Monarque is RERA registered.',
        referencedProjects: cards,
        followUps,
      },
    ]
    const merged = mergeServerMessages(serverMsgs, localMsgs)

    expect(merged[1].referencedProjects).toEqual(cards)
    expect(merged[1].followUps).toEqual(followUps)
  })
})
