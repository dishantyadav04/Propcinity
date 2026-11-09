import { describe, expect, it } from 'vitest'
import {
  SEO_DESCRIPTION_MAX,
  SEO_DESCRIPTION_MIN,
  SEO_TITLE_MAX,
  SEO_TITLE_MIN,
  seoLengthStatus,
  truncateForSearch,
} from '@/lib/seo-preview'

describe('truncateForSearch', () => {
  it('returns short text unchanged', () => {
    expect(truncateForSearch('Short title', SEO_TITLE_MAX)).toBe('Short title')
  })

  it('returns text exactly at the limit unchanged', () => {
    const exact = 'a'.repeat(SEO_TITLE_MAX)
    expect(truncateForSearch(exact, SEO_TITLE_MAX)).toBe(exact)
  })

  it('truncates long text to the limit including the ellipsis', () => {
    const out = truncateForSearch('b'.repeat(100), SEO_TITLE_MAX)
    expect(out).toHaveLength(SEO_TITLE_MAX)
    expect(out.endsWith('…')).toBe(true)
  })

  it('trims surrounding whitespace before measuring', () => {
    expect(truncateForSearch('  hello  ', SEO_TITLE_MAX)).toBe('hello')
  })
})

describe('seoLengthStatus', () => {
  it('flags empty values', () => {
    expect(seoLengthStatus(0, SEO_TITLE_MIN, SEO_TITLE_MAX)).toBe('empty')
  })

  it('flags values below the minimum', () => {
    expect(seoLengthStatus(SEO_TITLE_MIN - 1, SEO_TITLE_MIN, SEO_TITLE_MAX)).toBe('short')
    expect(seoLengthStatus(SEO_DESCRIPTION_MIN - 1, SEO_DESCRIPTION_MIN, SEO_DESCRIPTION_MAX)).toBe('short')
  })

  it('accepts values inside the range, including the boundaries', () => {
    expect(seoLengthStatus(SEO_TITLE_MIN, SEO_TITLE_MIN, SEO_TITLE_MAX)).toBe('good')
    expect(seoLengthStatus(SEO_TITLE_MAX, SEO_TITLE_MIN, SEO_TITLE_MAX)).toBe('good')
    expect(seoLengthStatus(SEO_DESCRIPTION_MAX, SEO_DESCRIPTION_MIN, SEO_DESCRIPTION_MAX)).toBe('good')
  })

  it('flags values above the maximum', () => {
    expect(seoLengthStatus(SEO_TITLE_MAX + 1, SEO_TITLE_MIN, SEO_TITLE_MAX)).toBe('long')
  })
})
