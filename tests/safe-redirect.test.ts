import { describe, it, expect } from 'vitest'
import { safeHttpUrl, safeInternalPath } from '@/lib/safe-redirect'

describe('safeInternalPath', () => {
  it('allows internal paths', () => expect(safeInternalPath('/compare?a=1')).toBe('/compare?a=1'))
  it('rejects protocol-relative', () => expect(safeInternalPath('//evil.com')).toBe('/dashboard'))
  it('rejects backslash trick', () => expect(safeInternalPath('/\\evil.com')).toBe('/dashboard'))
  it('rejects dot-segment protocol-relative bypasses', () => {
    expect(safeInternalPath('/.//evil.com')).toBe('/dashboard')
    expect(safeInternalPath('/..//evil.com')).toBe('/dashboard')
    expect(safeInternalPath('/a/..//evil.com')).toBe('/dashboard')
  })
  it('rejects ASCII control character bypasses', () => {
    expect(safeInternalPath('/\t/evil.com')).toBe('/dashboard')
    expect(safeInternalPath('/\n/evil.com')).toBe('/dashboard')
  })
  it('rejects absolute', () => expect(safeInternalPath('https://evil.com')).toBe('/dashboard'))
  it('uses fallback for empty', () => expect(safeInternalPath(null, '/x')).toBe('/x'))
})

describe('safeHttpUrl', () => {
  it('allows http and https URLs', () => {
    expect(safeHttpUrl('https://maharerait.maharashtra.gov.in/test')).toBe(
      'https://maharerait.maharashtra.gov.in/test',
    )
    expect(safeHttpUrl('http://localhost:3000/test')).toBe('http://localhost:3000/test')
  })
  it('rejects javascript: and data: URIs', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeHttpUrl('JAVASCRIPT:alert(1)', 'https://propcinity.in')).toBe('https://propcinity.in')
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined()
  })
})

