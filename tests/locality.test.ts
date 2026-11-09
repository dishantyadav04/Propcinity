import { describe, expect, it } from 'vitest'
import { isLocalityIndexable, normalizePlace, placeMentions } from '@/lib/locality'

describe('normalizePlace', () => {
  it('lowercases and collapses punctuation', () => {
    expect(normalizePlace('  SUS, Pune ')).toBe('sus pune')
    expect(normalizePlace('Pimpri-Chinchwad')).toBe('pimpri chinchwad')
  })

  it('handles null and undefined', () => {
    expect(normalizePlace(null)).toBe('')
    expect(normalizePlace(undefined)).toBe('')
  })
})

describe('placeMentions', () => {
  it('matches a whole phrase regardless of case and punctuation', () => {
    expect(placeMentions('Sus, Pune', 'sus')).toBe(true)
    expect(placeMentions('pimpri-chinchwad, pune', 'Pimpri Chinchwad')).toBe(true)
  })

  it('does not match a substring inside a longer word', () => {
    expect(placeMentions('Business Bay, Pune', 'Sus')).toBe(false)
    expect(placeMentions('Sushant Lok, Gurugram', 'Sus')).toBe(false)
  })

  it('matches a locality that is followed by more words', () => {
    expect(placeMentions('Baner Road, Pune', 'Baner')).toBe(true)
  })

  it('does not match an empty locality name', () => {
    expect(placeMentions('Baner, Pune', '')).toBe(false)
  })
})

describe('isLocalityIndexable', () => {
  it('indexes a locality only with two or more projects', () => {
    expect(isLocalityIndexable(2)).toBe(true)
    expect(isLocalityIndexable(5)).toBe(true)
    expect(isLocalityIndexable(1)).toBe(false)
    expect(isLocalityIndexable(0)).toBe(false)
  })
})
