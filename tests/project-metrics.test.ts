import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import {
  compareBy,
  medianPricePerSqft,
  minUnitPrice,
  possessionTime,
} from '@/lib/project-metrics'

function unit(price: number, area: number, pricePerSqFt?: number): UnitConfig {
  return {
    id: `${price}-${area}`,
    type: '2BHK',
    area,
    price,
    priceIsPlus: false,
    pricePerSqFt: pricePerSqFt ?? price / area,
  }
}

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    slug: 'p1',
    name: 'Project',
    builderName: 'Builder',
    location: 'Baner',
    city: 'Pune',
    lat: 0,
    lng: 0,
    tagline: '',
    description: '',
    reraStatus: 'registered',
    reraId: '',
    possessionDate: '2027-01-01',
    unitConfigs: [],
    pros: [],
    cons: [],
    amenities: [],
    images: [],
    constructionStatus: 'under_construction',
    constructionPercent: null,
    litigation: false,
    isPublished: true,
    ...overrides,
  }
}

describe('minUnitPrice', () => {
  it('picks the cheapest unit, not the first', () => {
    const p = project({ unitConfigs: [unit(9_000_000, 1000), unit(6_000_000, 800), unit(12_000_000, 1500)] })
    expect(minUnitPrice(p)).toBe(6_000_000)
  })

  it('returns null when no unit is priced', () => {
    expect(minUnitPrice(project({ unitConfigs: [unit(0, 0)] }))).toBeNull()
    expect(minUnitPrice(project({ unitConfigs: [] }))).toBeNull()
  })
})

describe('medianPricePerSqft', () => {
  it('computes the median across units', () => {
    const p = project({
      unitConfigs: [unit(10_000_000, 1000), unit(6_000_000, 800), unit(12_000_000, 1500)],
    })
    // 8000, 7500, 10000 -> 8000
    expect(medianPricePerSqft(p)).toBe(8000)
  })

  it('averages the middle pair for an even count', () => {
    const p = project({ unitConfigs: [unit(8_000_000, 1000), unit(10_000_000, 1000)] })
    expect(medianPricePerSqft(p)).toBe(9000)
  })
})

describe('possessionTime', () => {
  it('treats ready-to-move as earliest', () => {
    expect(possessionTime(project({ constructionStatus: 'ready_to_move' }))).toBe(0)
  })

  it('returns null for an unparseable date', () => {
    expect(possessionTime(project({ possessionDate: '' }))).toBeNull()
  })
})

describe('compareBy', () => {
  const a = project({ id: 'a', possessionDate: '2026-01-01' })
  const b = project({ id: 'b', possessionDate: '2028-01-01' })
  const unknown = project({ id: 'u', possessionDate: '' })

  it('puts unknown values last ascending', () => {
    const sorted = [unknown, b, a].sort(compareBy((p) => possessionTime(p), 'asc'))
    expect(sorted.map((p) => p.id)).toEqual(['a', 'b', 'u'])
  })

  it('puts unknown values last descending too', () => {
    const sorted = [unknown, a, b].sort(compareBy((p) => possessionTime(p), 'desc'))
    expect(sorted.map((p) => p.id)).toEqual(['b', 'a', 'u'])
  })

  it('puts ready-to-move first for possession ascending', () => {
    const ready = project({ id: 'r', constructionStatus: 'ready_to_move' })
    const sorted = [b, ready, a].sort(compareBy((p) => possessionTime(p), 'asc'))
    expect(sorted.map((p) => p.id)).toEqual(['r', 'a', 'b'])
  })
})
