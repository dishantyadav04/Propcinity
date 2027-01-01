import { describe, it, expect } from 'vitest'
import { getDashboardIds, getAutoMatchedIds, DASHBOARD_TOP_N, RankedProject } from '@/lib/dashboard-list'
import type { Project } from '@/types/project'

const mk = (n: number): Project[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, constructionPercent: 100 - i, unitConfigs: [] }) as unknown as Project)

const rankedFrom = (projects: Project[]): RankedProject[] =>
  projects.map((p, i) => ({ id: p.id, percent: 90 - i, breakdown: {} as unknown as RankedProject['breakdown'], project: p }))

describe('dashboard list', () => {
  const projects = mk(14)
  const ranked = rankedFrom(projects)

  it('auto list is the top 10', () => {
    expect(getAutoMatchedIds(projects, ranked, [])).toEqual(projects.slice(0, DASHBOARD_TOP_N).map(p => p.id))
  })

  it('auto-matched projects count as "on dashboard" (Explorer shows ✓)', () => {
    const d = getDashboardIds(projects, ranked, [], [])
    expect(d.idSet.has('p1')).toBe(true)
    expect(d.idSet.has('p11')).toBe(false)
  })

  it('adding a project KEEPS the 10 matches and appends the new one', () => {
    const d = getDashboardIds(projects, ranked, ['p12'], [])
    expect(d.allIds).toHaveLength(11)
    expect(d.allIds.slice(0, 10)).toEqual(d.autoIds)
    expect(d.allIds[10]).toBe('p12')
  })

  it('curated id that is already auto-matched is not duplicated', () => {
    const d = getDashboardIds(projects, ranked, ['p3'], [])
    expect(d.allIds).toHaveLength(10)
  })

  it('removing an auto-matched project lets the next best fill in', () => {
    const d = getDashboardIds(projects, ranked, [], ['p1'])
    expect(d.idSet.has('p1')).toBe(false)
    expect(d.autoIds).toHaveLength(10)
    expect(d.idSet.has('p11')).toBe(true)
  })

  it('works without intent (fallback by construction %)', () => {
    const d = getDashboardIds(projects, [], [], [])
    expect(d.autoIds).toHaveLength(10)
    expect(d.autoIds[0]).toBe('p1')
  })

  it('ignores curated ids that no longer exist', () => {
    const d = getDashboardIds(projects, ranked, ['ghost'], [])
    expect(d.allIds).toHaveLength(10)
  })
})
