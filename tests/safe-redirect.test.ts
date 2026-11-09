import { describe, it, expect } from 'vitest'
import { safeInternalPath } from '@/lib/safe-redirect'

describe('safeInternalPath', () => {
  it('allows internal paths', () => expect(safeInternalPath('/compare?a=1')).toBe('/compare?a=1'))
  it('rejects protocol-relative', () => expect(safeInternalPath('//evil.com')).toBe('/dashboard'))
  it('rejects backslash trick', () => expect(safeInternalPath('/\\evil.com')).toBe('/dashboard'))
  it('rejects absolute', () => expect(safeInternalPath('https://evil.com')).toBe('/dashboard'))
  it('uses fallback for empty', () => expect(safeInternalPath(null, '/x')).toBe('/x'))
})
