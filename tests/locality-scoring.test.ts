import { describe, expect, it } from 'vitest'
import {
  buildProjectConsultingSummary,
  getDefaultLocalityReport,
  isIndicatorStale,
  LOCALITY_INDICATOR_KEYS,
  RED_RISK_FLAG_SCORE_CAP,
  scoreLocality,
  type LocalityIndicator,
  type LocalityOutlook,
  type LocalityRiskFlag,
} from '@/lib/locality-scoring'
import type { Project } from '@/types/project'

const OUTLOOK: LocalityOutlook = {
  lowPct: 4,
  basePct: 6.5,
  highPct: 9,
  horizonYears: 5,
  assumptions: 'Assumes steady IT demand and metro completion.',
  source: 'PMC DP',
  updatedAt: '2026-11-12T00:00:00Z',
}

function makeIndicators(overrides: Partial<Record<(typeof LOCALITY_INDICATOR_KEYS)[number], number>> = {}): LocalityIndicator[] {
  return LOCALITY_INDICATOR_KEYS.map((key) => ({
    key,
    score: overrides[key] ?? 85,
    valueLabel: 'Measured',
    source: 'PMC DP',
    updatedAt: '2026-11-12T00:00:00Z',
    staleAfterDays: 90,
  }))
}

describe('locality intelligence & deterministic scoring', () => {
  it('caps locality score at 60 whenever a red risk flag is present', () => {
    const redFlags: LocalityRiskFlag[] = [
      {
        category: 'dispute',
        severity: 'red',
        summary: 'Adjacent DP approach road under dispute',
        source: 'Revenue Records',
        updatedAt: '2026-11-12T00:00:00Z',
      },
    ]

    const clean = scoreLocality('Baner', 'Pune', makeIndicators(), [], OUTLOOK, 'live_in', [], new Date('2026-12-08T00:00:00Z'))
    const flagged = scoreLocality('Baner', 'Pune', makeIndicators(), redFlags, OUTLOOK, 'live_in', [], new Date('2026-12-08T00:00:00Z'))

    expect(clean.finalScore).toBe(85)
    expect(clean.cappedByRedFlag).toBe(false)
    expect(flagged.rawScore).toBe(85)
    expect(flagged.finalScore).toBe(RED_RISK_FLAG_SCORE_CAP)
    expect(flagged.cappedByRedFlag).toBe(true)
    expect(flagged.cappedAt).toBe(60)
  })

  it('weights indicators differently for live_in vs invest goals', () => {
    const skewed = makeIndicators({
      water_civic: 95,
      livability: 95,
      price_momentum: 40,
      supply_balance: 40,
    })
    const liveIn = scoreLocality('Kothrud', 'Pune', skewed, [], OUTLOOK, 'live_in', [], new Date('2026-12-08T00:00:00Z'))
    const invest = scoreLocality('Kothrud', 'Pune', skewed, [], OUTLOOK, 'invest', [], new Date('2026-12-08T00:00:00Z'))

    expect(liveIn.finalScore).toBeGreaterThan(invest.finalScore)
  })

  it('flags indicators past staleAfterDays threshold as stale', () => {
    const now = new Date('2026-12-08T00:00:00Z')
    expect(isIndicatorStale('2026-11-12T00:00:00Z', 90, now)).toBe(false)
    expect(isIndicatorStale('2026-06-01T00:00:00Z', 90, now)).toBe(true)
    expect(isIndicatorStale('invalid-date', 90, now)).toBe(true)
  })

  it('never uses commission as an input to project scoring or fit summaries', () => {
    const baseProject: Project = {
      id: 'p-1',
      slug: 'verbena-residences',
      name: 'Verbena Residences',
      builderName: 'Verbena Builders',
      location: 'Baner',
      city: 'Pune',
      lat: 18.56,
      lng: 73.78,
      tagline: '',
      description: '',
      reraStatus: 'registered',
      reraId: 'P52100028491',
      possessionDate: '2027-12-31',
      unitConfigs: [{ id: 'u1', type: '3BHK', area: 1180, price: 11_600_000, priceIsPlus: false, pricePerSqFt: 9830 }],
      pros: ['Low loading factor'],
      cons: ['Approach road widening pending'],
      amenities: ['Covered parking'],
      images: [],
      constructionStatus: 'under_construction',
      constructionPercent: 55,
      litigation: false,
      isPublished: true,
    }

    const withHighCommission = {
      ...baseProject,
      commissionRate: 9.5,
      commission_rate: 9.5,
      brokeragePct: 12,
    } as unknown as Project

    const locality = getDefaultLocalityReport('Baner', 'Pune', 'live_in')
    const s1 = buildProjectConsultingSummary(baseProject, [baseProject], null, locality)
    const s2 = buildProjectConsultingSummary(withHighCommission, [withHighCommission], null, locality)

    expect(s1).toEqual(s2)
    expect(s1.whyFits.length).toBeGreaterThan(0)
    expect(s1.allInCost).toBeGreaterThan(11_600_000)
  })
})
