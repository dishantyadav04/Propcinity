import { describe, expect, it } from 'vitest'
import { serializeJsonLd } from '@/lib/seo'

describe('serializeJsonLd', () => {
  it('escapes "<" so page content cannot close the script tag', () => {
    const html = serializeJsonLd({ name: 'Block </script><script>alert(1)</script>' })
    expect(html).not.toContain('</script>')
    expect(html).toContain('\\u003c/script>')
  })

  it('still produces valid JSON that parses back to the input', () => {
    const data = { '@type': 'FAQPage', text: 'Price < ₹1 crore & ready' }
    expect(JSON.parse(serializeJsonLd(data))).toEqual(data)
  })

  it('escapes line and paragraph separators', () => {
    const html = serializeJsonLd({ text: 'a\u2028b\u2029c' })
    expect(html).not.toContain('\u2028')
    expect(html).not.toContain('\u2029')
    expect(html).toContain('\\u2028')
    expect(html).toContain('\\u2029')
  })
})
