import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/lib/csv-parse'

describe('parseCsv', () => {
  it('parses simple rows', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('handles CRLF and a trailing newline', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('keeps commas, newlines and escaped quotes inside quoted fields', () => {
    expect(parseCsv('name,note\n"Skyline, Pune","line one\nline ""two"""')).toEqual([
      ['name', 'note'],
      ['Skyline, Pune', 'line one\nline "two"'],
    ])
  })

  it('strips a UTF-8 BOM', () => {
    expect(parseCsv('\uFEFFa,b\n1,2')[0]).toEqual(['a', 'b'])
  })

  it('returns an empty array for an empty file', () => {
    expect(parseCsv('')).toEqual([])
  })
})
