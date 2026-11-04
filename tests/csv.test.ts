import { describe, expect, it } from 'vitest'
import { csvCell, csvRow } from '@/lib/csv'

describe('csvCell', () => {
  it('neutralises spreadsheet formula prefixes', () => {
    expect(csvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"')
    expect(csvCell('+919999999999')).toBe('"\'+919999999999"')
    expect(csvCell('-1')).toBe('"\'-1"')
    expect(csvCell('@import')).toBe('"\'@import"')
    expect(csvCell('\tTabbed')).toBe(`"'\tTabbed"`)
    expect(csvCell('\rCarriage')).toBe(`"'\rCarriage"`)
  })

  it('escapes embedded double quotes', () => {
    expect(csvCell('He said "hello"')).toBe('"He said ""hello"""')
  })

  it('handles null and undefined', () => {
    expect(csvCell(null)).toBe('""')
    expect(csvCell(undefined)).toBe('""')
  })

  it('keeps commas and newlines inside the quoted cell', () => {
    expect(csvCell('Pune, Maharashtra')).toBe('"Pune, Maharashtra"')
    expect(csvCell('line one\nline two')).toBe('"line one\nline two"')
  })

  it('does not add an apostrophe to ordinary text', () => {
    expect(csvCell('Rahul Sharma')).toBe('"Rahul Sharma"')
    expect(csvCell(42)).toBe('"42"')
  })
})

describe('csvRow', () => {
  it('joins cells with commas', () => {
    expect(csvRow(['a', 'b,c', '=danger'])).toBe('"a","b,c","\'=danger"')
  })
})
