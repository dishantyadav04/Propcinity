import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import { computeCost, ltvForPrice } from '@/lib/cost-of-ownership'
import { calculateEMI } from '@/lib/finance-calculations'

const EMI_RATE = 8.5
const EMI_MONTHS = 240

const baseProject: Project = {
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
  reraId: 'P1',
  possessionDate: '2028-06-30',
  unitConfigs: [],
  pros: [],
  cons: [],
  amenities: [],
  images: [],
  constructionStatus: 'under_construction',
  constructionPercent: 30,
  litigation: false,
  isPublished: true,
}

const unitWithPrice = (price: number): UnitConfig => ({
  id: 'u1',
  type: '2BHK',
  area: 800,
  price,
  priceIsPlus: false,
  pricePerSqFt: Math.round(price / 800),
  parking: 0,
})

describe('compare page EMI uses RBI LTV tiers', () => {
  it('uses an 80% loan for a 60 lakh price and matches computeCost', () => {
    const price = 6_000_000
    expect(ltvForPrice(price)).toBe(0.8)
    const loan = Math.round(price * ltvForPrice(price))
    expect(loan).toBe(4_800_000)

    const compareEmi = calculateEMI(loan, EMI_RATE, EMI_MONTHS)
    const cost = computeCost(baseProject, unitWithPrice(price), { ratePct: EMI_RATE, tenureYears: 20 })
    expect(cost.loan).toBe(4_800_000)
    expect(compareEmi).toBe(cost.monthlyEmi)
  })

  it('uses a 90% loan for a 25 lakh price and matches computeCost', () => {
    const price = 2_500_000
    expect(ltvForPrice(price)).toBe(0.9)
    const loan = Math.round(price * ltvForPrice(price))
    expect(loan).toBe(2_250_000)

    const compareEmi = calculateEMI(loan, EMI_RATE, EMI_MONTHS)
    const cost = computeCost(baseProject, unitWithPrice(price), { ratePct: EMI_RATE, tenureYears: 20 })
    expect(cost.loan).toBe(2_250_000)
    expect(compareEmi).toBe(cost.monthlyEmi)
  })

  it('wires ltvForPrice into app/compare/page.tsx without the legacy 85% loan share', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/compare/page.tsx'), 'utf8')
    expect(source).toContain('ltvForPrice')
    expect(source).not.toContain('EMI_LOAN_SHARE')
    expect(source).not.toContain('85% loan')
  })
})
