import { describe, expect, it } from 'vitest'
import {
  PROJECT_IMPORT_TEMPLATE,
  parseProjectImportRows,
} from '@/lib/project-import'

describe('parseProjectImportRows', () => {
  it('accepts the downloadable template as a valid import', () => {
    const { rows, headerErrors } = parseProjectImportRows(PROJECT_IMPORT_TEMPLATE)

    expect(headerErrors).toEqual([])
    expect(rows).toHaveLength(1)
    expect(rows[0].errors).toEqual([])
    expect(rows[0].payload).toMatchObject({
      name: 'Skyline Heights',
      slug: 'skyline-heights',
      builder_name: 'Skyline Builders',
      location: 'Baner',
      city: 'Pune',
      rera_status: 'registered',
      possession_date: '2028-06-30',
      construction_status: 'under_construction',
      construction_percent: 40,
      is_published: false,
    })
  })

  it('generates a slug when the column is blank', () => {
    const { rows } = parseProjectImportRows('name,slug\nSkyline Heights,\n')

    expect(rows[0].errors).toEqual([])
    expect(rows[0].payload.slug).toBe('skyline-heights')
  })

  it('requires a name column', () => {
    expect(parseProjectImportRows('slug,city\nfoo,Pune').headerErrors).toEqual([
      'The file needs a "name" column.',
    ])
  })

  it('reports invalid enums, dates and percentages per row', () => {
    const csv = [
      'name,rera_status,possession_date,construction_status,construction_percent',
      'Bad Row,nope,31-12-2028,launching,140',
    ].join('\n')

    const { rows } = parseProjectImportRows(csv)

    expect(rows[0].errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('possession_date'),
        expect.stringContaining('rera_status'),
        expect.stringContaining('construction_status'),
        expect.stringContaining('construction_percent'),
      ])
    )
  })

  it('accepts header aliases and booleans', () => {
    const csv = ['Project Name,Published', 'Alias Tower,yes'].join('\n')
    const { rows } = parseProjectImportRows(csv)

    expect(rows[0].errors).toEqual([])
    expect(rows[0].payload).toMatchObject({ name: 'Alias Tower', is_published: true })
  })

  it('keeps a row usable even when a later row is invalid', () => {
    const csv = ['name,construction_percent', 'Good Tower,', 'Bad Tower,200'].join('\n')
    const { rows } = parseProjectImportRows(csv)

    expect(rows).toHaveLength(2)
    expect(rows[0].errors).toEqual([])
    expect(rows[1].errors.length).toBeGreaterThan(0)
  })

  it('rejects a header-only file', () => {
    expect(parseProjectImportRows('name\n').headerErrors).toEqual(['No data rows found.'])
  })
})
