import { describe, expect, it } from 'vitest'
import { evaluateProjectFit } from '@/lib/fit-checks'
import type { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'

const NOW = new Date('2026-12-27T00:00:00Z')

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    slug: 'sample-baner',
    name: 'Sample Baner',
    builderName: 'Sample Builders',
    city: 'Pune',
    location: 'Baner',
    constructionStatus: 'under_construction',
    possessionDate: '2028-06-01',
    reraStatus: 'registered',
    litigation: false,
    unitConfigs: [
      { id: 'u1', type: '3 BHK', area: 1150, price: 11_500_000, priceIsPlus: false, pricePerSqFt: 10_000 },
    ],
    images: [],
    amenities: [],
    pros: [],
    cons: [],
    ...overrides,
  } as Project
}

function makeIntent(overrides: Partial<UserIntent> = {}): UserIntent {
  return {
    city: 'Pune',
    subLocations: ['Baner'],
    bhkType: ['3BHK'],
    budget: { min: 9_000_000, max: 12_500_000, isOpenMax: false },
    timeline: '1_to_2_years',
    propertyType: ['apartment'],
    preferences: [],
    ...overrides,
  } as UserIntent
}

describe('evaluateProjectFit', () => {
  it('returns hasBrief=false and empty cardChecks when no brief is set, while preserving warnings', () => {
    const project = makeProject({ reraStatus: 'expired', litigation: true })
    const summary = evaluateProjectFit(project, null, { now: NOW })

    expect(summary.hasBrief).toBe(false)
    expect(summary.cardChecks).toHaveLength(0)
    expect(summary.warnings.map((w) => w.code)).toEqual(['rera_expired', 'litigation'])
  })

  it('returns up to 4 plain brief fit checks with fits / does_not_fit / unknown statuses', () => {
    const project = makeProject()
    const summary = evaluateProjectFit(project, makeIntent(), { now: NOW })

    expect(summary.hasBrief).toBe(true)
    expect(summary.cardChecks).toHaveLength(4)
    expect(summary.checks.find((c) => c.key === 'budget')).toMatchObject({
      status: 'fits',
      text: 'Within your budget',
    })
    expect(summary.checks.find((c) => c.key === 'location')).toMatchObject({
      status: 'fits',
      text: 'In your preferred area',
    })
    expect(summary.checks.find((c) => c.key === 'bhk')).toMatchObject({
      status: 'fits',
      text: '3 BHK available',
    })
    expect(summary.checks.find((c) => c.key === 'timeline')?.status).toBe('fits')
    expect(summary.checks.find((c) => c.key === 'rera')).toMatchObject({
      status: 'fits',
      text: 'MahaRERA registered',
    })
  })

  it('reports exact amount over budget when above buyer ceiling', () => {
    const project = makeProject({
      unitConfigs: [{ id: 'u2', type: '3 BHK', area: 1200, price: 14_000_000, priceIsPlus: false, pricePerSqFt: 11_667 }],
    })
    const summary = evaluateProjectFit(project, makeIntent(), { now: NOW })

    const budget = summary.checks.find((c) => c.key === 'budget')
    expect(budget?.status).toBe('does_not_fit')
    expect(budget?.text).toMatch(/Above your budget by/i)
  })

  it('never shows missing project data as a pass', () => {
    const project = makeProject({
      unitConfigs: [],
      possessionDate: undefined,
      reraStatus: undefined,
      location: '',
    })
    const summary = evaluateProjectFit(project, makeIntent(), { now: NOW })

    for (const check of summary.checks) {
      expect(check.status).toBe('unknown')
    }
  })

  it('omits checks for preferences the buyer has not set', () => {
    const project = makeProject()
    const summary = evaluateProjectFit(
      project,
      makeIntent({
        subLocations: [],
        bhkType: [],
        timeline: undefined,
        budget: { min: 0, max: 12_500_000, isOpenMax: false },
      }),
      { now: NOW },
    )

    expect(summary.checks.map((c) => c.key)).toEqual(['budget', 'rera'])
    expect(summary.cardChecks.map((c) => c.key)).toEqual(['budget', 'rera'])
  })
})
