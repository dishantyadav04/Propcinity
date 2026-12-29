import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { SEGMENT_LABELS, buildBreadcrumbs } from '@/lib/admin-breadcrumbs'

const ADMIN_DIR = path.resolve(process.cwd(), 'app', 'admin')

// Every route under app/admin as its list of URL segments, e.g.
// app/admin/projects/[id]/analytics/page.tsx -> ['projects', '[id]', 'analytics'].
function collectSegmentLists(dir: string, base: string[] = []): string[][] {
  const routes: string[][] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      routes.push(...collectSegmentLists(full, [...base, entry.name]))
    } else if (entry.name === 'page.tsx') {
      routes.push(base)
    }
  }
  return routes
}

describe('admin breadcrumbs', () => {
  it('labels every static admin route segment', () => {
    const missing = new Set<string>()
    for (const segments of collectSegmentLists(ADMIN_DIR)) {
      for (const segment of segments) {
        if (segment.startsWith('[')) continue
        if (!SEGMENT_LABELS[segment]) missing.add(segment)
      }
    }
    expect(
      [...missing].sort(),
      'Add the missing segment label to lib/admin-breadcrumbs.ts so the admin header does not fall back to "Detail".',
    ).toEqual([])
  })

  it('uses route labels instead of the "Detail" fallback', () => {
    expect(buildBreadcrumbs('/', null)).toEqual([
      { label: 'Admin', href: '/' },
      { label: 'Overview' },
    ])
    expect(buildBreadcrumbs('/team', null)).toEqual([
      { label: 'Admin', href: '/' },
      { label: 'Team' },
    ])
    expect(buildBreadcrumbs('/projects/abc/analytics', 'VTP Volare')).toEqual([
      { label: 'Admin', href: '/' },
      { label: 'Projects', href: '/projects' },
      { label: 'VTP Volare' },
      { label: 'Analytics' },
    ])
    // Also normalizes legacy /admin-prefixed paths cleanly
    expect(buildBreadcrumbs('/admin/team', null)).toEqual([
      { label: 'Admin', href: '/' },
      { label: 'Team' },
    ])
  })
})
