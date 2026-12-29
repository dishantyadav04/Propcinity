import { describe, expect, it } from 'vitest'
import sanitizeHtml from 'sanitize-html'
import { sanitizePostgrestSearch } from '@/lib/postgrest-sanitize'
import { SANITIZE_CONFIG } from '@/lib/sanitize'
import { csvCell } from '@/lib/csv'
import { CaptureEnvelopeSchema } from '@/lib/rera/capture-format'
import { projectSchema } from '@/lib/project-schema'

describe('sanitizePostgrestSearch', () => {
  it('strips PostgREST filter delimiters, quotes, backslashes, and LIKE wildcards', () => {
    expect(sanitizePostgrestSearch('foo,id.neq.0,name.ilike.%bar%')).toBe('foo id.neq.0 name.ilike. bar')
    expect(sanitizePostgrestSearch('test")or(email.ilike.*admin*')).toBe('test or email.ilike. admin')
    expect(sanitizePostgrestSearch("a\\b'c_d%e*f")).toBe('a b c d e f')
  })

  it('bounds length and trims whitespace', () => {
    expect(sanitizePostgrestSearch('   Hinjewadi Phase 2   ')).toBe('Hinjewadi Phase 2')
    expect(sanitizePostgrestSearch('a'.repeat(200), 60)).toHaveLength(60)
  })
})

describe('SANITIZE_CONFIG iframe protocol enforcement', () => {
  it('allows https YouTube and Vimeo iframes', () => {
    const out = sanitizeHtml('<iframe src="https://www.youtube.com/embed/abc"></iframe>', SANITIZE_CONFIG)
    expect(out).toContain('https://www.youtube.com/embed/abc')
  })

  it('strips non-https and untrusted iframes', () => {
    expect(
      sanitizeHtml('<iframe src="http://www.youtube.com/embed/abc"></iframe>', SANITIZE_CONFIG),
    ).toBe('')
    expect(
      sanitizeHtml('<iframe src="https://evil.example/phish"></iframe>', SANITIZE_CONFIG),
    ).toBe('')
  })
})

describe('URL schema XSS protocol guards', () => {
  it('rejects javascript: officialUrl in CaptureEnvelopeSchema', () => {
    const res = CaptureEnvelopeSchema.safeParse({
      reraId: 'P52100018788',
      capturedAt: new Date().toISOString(),
      officialUrl: 'javascript:alert(1)',
    })
    expect(res.success).toBe(false)
  })

  it('rejects javascript: brochure_url and reraLink in projectSchema', () => {
    const badBrochure = projectSchema.safeParse({
      name: 'Test Project',
      slug: 'test-project',
      builder_name: 'Builder',
      location: 'Baner',
      city: 'Pune',
      lat: 18.55,
      lng: 73.78,
      brochure_url: 'javascript:alert(1)',
    })
    expect(badBrochure.success).toBe(false)

    const badRera = projectSchema.safeParse({
      name: 'Test Project',
      slug: 'test-project',
      builder_name: 'Builder',
      location: 'Baner',
      city: 'Pune',
      lat: 18.55,
      lng: 73.78,
      rera_registrations: [{ id: '1', reraId: 'P52100018788', reraLink: 'javascript:alert(1)' }],
    })
    expect(badRera.success).toBe(false)
  })
})

describe('csvCell hardened formula neutralization', () => {
  it('neutralizes leading whitespace before formula characters and leading newlines', () => {
    expect(csvCell(' =CMD()')).toBe('"\' =CMD()"')
    expect(csvCell('\n=1+1')).toBe('"\'\n=1+1"')
  })
})
