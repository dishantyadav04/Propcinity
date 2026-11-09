import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import { affordability, computeCost, gstPercent, ltvForPrice } from '@/lib/cost-of-ownership'
import { calculateEMI } from '@/lib/finance-calculations'

function unit(overrides: Partial<UnitConfig> = {}): UnitConfig {
  return {
    id: 'u1',
    type: '2BHK',
    area: 800,
    price: 6_000_000,
    priceIsPlus: false,
    pricePerSqFt: 7500,
    parking: 1,
    ...overrides,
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

describe('gstPercent', () => {
  it('is 0% for a ready-to-move unit with an occupancy certificate', () => {
    const p = project({ constructionStatus: 'ready_to_move', occupancyCertificate: true })
    expect(gstPercent(p, 6_000_000, 800)).toBe(0)
    expect(computeCost(p, unit({ price: 6_000_000 }), { ratePct: 8.5, tenureYears: 20 }).gst).toBe(0)
  })

  it('is 1% for an affordable under-construction unit', () => {
    const p = project({ constructionStatus: 'under_construction' })
    expect(gstPercent(p, 4_000_000, 600)).toBe(1)
  })

  it('is 5% for a non-affordable under-construction unit', () => {
    const p = project({ constructionStatus: 'under_construction' })
    expect(gstPercent(p, 9_000_000, 1200)).toBe(5)
  })
})

describe('ltvForPrice', () => {
  it('follows the RBI bands', () => {
    expect(ltvForPrice(3_000_000)).toBe(0.9)
    expect(ltvForPrice(5_000_000)).toBe(0.8)
    expect(ltvForPrice(8_000_000)).toBe(0.75)
  })
})

describe('computeCost', () => {
  it('caps registration at ₹30,000', () => {
    const cost = computeCost(project(), unit({ price: 6_000_000 }), { ratePct: 8.5, tenureYears: 20 })
    expect(cost.registration).toBe(30_000)
  })

  it('marks maintenance as an estimate when the project has no figure', () => {
    const cost = computeCost(project(), unit({ area: 800 }), { ratePct: 8.5, tenureYears: 20 })
    expect(cost.maintenanceIsEstimate).toBe(true)
    expect(cost.maintenanceUpfront).toBe(800 * 3 * 12)
  })
})

describe('calculateEMI', () => {
  it('handles a 0% interest loan', () => {
    expect(calculateEMI(1_200_000, 0, 240)).toBe(5000)
  })
})

describe('affordability', () => {
  it('is comfortable at 25% of income', () => {
    expect(affordability(40_000, 0, 10_000)?.status).toBe('comfortable')
  })

  it('is a stretch at 40% of income', () => {
    expect(affordability(40_000, 0, 16_000)?.status).toBe('stretch')
  })

  it('is risky at 50% of income', () => {
    expect(affordability(40_000, 0, 20_000)?.status).toBe('risky')
  })

  it('returns null when income is missing', () => {
    expect(affordability(0, 0, 10_000)).toBeNull()
  })
})
