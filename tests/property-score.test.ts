import { describe, expect, it } from 'vitest'
import {
  getPropertyScoreTier,
  rankProperties,
  scoreProjectCatalog,
  scoreProperty,
  scorePropertyUnit,
} from '@/lib/property-score'
import {
  aggregateReraSummaries,
  summarizeReraDbRow,
  summarizeReraDossier,
} from '@/lib/rera/summary'
import { rankProjectsUnified } from '@/lib/dashboard-list'
import type { Project, ReraDossierSummary, UnitConfig } from '@/types/project'
import type { UserIntent } from '@/types/user'
import type { StoredFinance } from '@/lib/finance-profile'
import type { ReraProjectDossier } from '@/lib/rera/types'

const NOW = new Date('2026-06-01T00:00:00Z')

function mkUnit(overrides: Partial<UnitConfig> = {}): UnitConfig {
  return {
    id: 'u1',
    type: '2BHK',
    area: 900,
    price: 8_000_000,
    priceIsPlus: false,
    pricePerSqFt: 8_889,
    ...overrides,
  }
}

function mkSummary(overrides: Partial<ReraDossierSummary> = {}): ReraDossierSummary {
  return {
    reraId: 'P52100012345',
    status: 'Active',
    registrationDate: '2024-01-01',
    originalCompletionDate: '2028-06-30',
    revisedCompletionDate: '2028-06-30',
    extensionMonths: 0,
    totalUnits: 200,
    soldUnits: 130,
    salesPct: 65,
    constructionPct: 55,
    complaintsCount: 0,
    escalatedComplaintsCount: 0,
    litigationsCount: 0,
    hasInjunction: false,
    encumbranceCount: 0,
    costIncurredRatio: 0.54,
    financialWorkDonePct: 55,
    statutoryDocCategories: 4,
    criticalChangelogCount: 0,
    fieldCompleteness: 'full',
    lastSyncedAt: '2026-05-25T00:00:00Z',
    ...overrides,
  }
}

function mkProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    slug: 'alpha-heights',
    name: 'Alpha Heights',
    builderName: 'Alpha Developers',
    builderCompletedProjects: 12,
    builderYearsExperience: 18,
    location: 'Hinjewadi',
    city: 'Pune',
    lat: 18.59,
    lng: 73.73,
    tagline: '',
    description: '',
    reraStatus: 'registered',
    reraId: 'P52100012345',
    reraSummary: mkSummary(),
    possessionDate: '2028-06-30',
    reraPossessionDate: '2028-06-30',
    unitConfigs: [mkUnit()],
    pros: ['Near metro'],
    cons: [],
    amenities: ['Clubhouse', 'Gym', 'Swimming Pool'],
    images: [],
    constructionStatus: 'under_construction',
    constructionPercent: 55,
    litigation: false,
    commencementCertificate: true,
    bankApprovals: [
      { bankName: 'SBI' },
      { bankName: 'HDFC' },
      { bankName: 'ICICI' },
      { bankName: 'Axis Bank' },
    ],
    paymentPlans: [{ name: 'CLP', description: 'Construction linked' }],
    isPublished: true,
    ...overrides,
  }
}

function mkIntent(overrides: Partial<UserIntent> = {}): UserIntent {
  return {
    name: 'Aarav',
    phone: '',
    email: '',
    city: 'Pune',
    subLocations: ['Hinjewadi'],
    workLocation: '',
    purpose: 'self-use',
    propertyType: ['apartment'],
    bhkType: ['2BHK'],
    budget: { min: 6_000_000, max: 10_000_000 },
    timeline: '3_to_5_years',
    preferences: ['Clubhouse', 'Gym'],
    location: 'Hinjewadi',
    rejectedProjects: [],
    savedProjects: [],
    ...overrides,
  }
}

function mkFinance(overrides: Partial<StoredFinance> = {}): StoredFinance {
  return {
    v: 2,
    monthlyIncome: 250_000,
    coApplicantIncome: 100_000,
    existingEmis: 10_000,
    age: 32,
    employment: 'salaried',
    savings: 4_500_000,
    creditBand: 'excellent',
    monthlyRent: 28_000,
    ratePct: 8.5,
    tenureYears: 20,
    ...overrides,
  }
}

describe('Adaptive 3-pillar property scoring modes', () => {
  it('scores guests (no brief, no finance) in universal mode using MahaRERA + Market Value', () => {
    const peers = [
      mkProject({ id: 'peer-1', unitConfigs: [mkUnit({ price: 9_900_000, pricePerSqFt: 11_000 })] }),
      mkProject({ id: 'peer-2', unitConfigs: [mkUnit({ price: 9_450_000, pricePerSqFt: 10_500 })] }),
      mkProject({ id: 'peer-3', unitConfigs: [mkUnit({ price: 9_000_000, pricePerSqFt: 10_000 })] }),
    ]
    const target = mkProject({ id: 'target', unitConfigs: [mkUnit({ price: 8_000_000, pricePerSqFt: 8_889 })] })

    const res = scoreProperty(target, { allProjects: [target, ...peers], now: NOW })

    expect(res.mode).toBe('universal')
    expect(res.scoreLabel).toBe('Score')
    expect(res.pillars.preferences.active).toBe(false)
    expect(res.pillars.preferences.weight).toBe(0)
    expect(res.pillars.financial.weight).toBe(45)
    expect(res.pillars.maharera.weight).toBe(55)
    expect(res.dataCoverage).toEqual({
      hasBrief: false,
      hasFinance: false,
      hasReraDossier: true,
      hasMarketBenchmark: true,
    })
    expect(res.totalScore).toBeGreaterThanOrEqual(85)
  })

  it('switches to personalized_brief mode when buyer brief is provided without finance profile', () => {
    const res = scoreProperty(mkProject(), { intent: mkIntent(), now: NOW })

    expect(res.mode).toBe('personalized_brief')
    expect(res.scoreLabel).toBe('Match')
    expect(res.pillars.preferences.weight).toBe(60)
    expect(res.pillars.financial.weight).toBe(15)
    expect(res.pillars.maharera.weight).toBe(25)
    expect(res.totalScore).toBeGreaterThanOrEqual(85)
  })

  it('switches to finance_only mode when finance profile is set without buyer brief', () => {
    const res = scoreProperty(mkProject(), { finance: mkFinance(), now: NOW })

    expect(res.mode).toBe('finance_only')
    expect(res.scoreLabel).toBe('Fit')
    expect(res.pillars.preferences.active).toBe(false)
    expect(res.pillars.financial.weight).toBe(55)
    expect(res.pillars.maharera.weight).toBe(45)
    expect(res.fundingPlan?.verdict).toBe('ready')
    expect(res.totalScore).toBeGreaterThanOrEqual(85)
  })

  it('switches to personalized_full mode when both brief and finance profile exist', () => {
    const res = scoreProperty(mkProject(), {
      intent: mkIntent(),
      finance: mkFinance(),
      now: NOW,
    })

    expect(res.mode).toBe('personalized_full')
    expect(res.pillars.preferences.weight).toBe(50)
    expect(res.pillars.financial.weight).toBe(25)
    expect(res.pillars.maharera.weight).toBe(25)
    expect(res.totalScore).toBeGreaterThanOrEqual(88)
  })

  it('shifts weight toward Financial & Value for investment-purpose buyers', () => {
    const res = scoreProperty(mkProject(), {
      intent: mkIntent({ purpose: 'investment' }),
      finance: mkFinance(),
      now: NOW,
    })

    expect(res.pillars.preferences.weight).toBe(45)
    expect(res.pillars.financial.weight).toBe(30)
    expect(res.pillars.maharera.weight).toBe(25)
  })

  it('applies hard city filter (totalScore 0, differentCity true) when city does not match', () => {
    const res = scoreProperty(mkProject({ city: 'Pune' }), {
      intent: mkIntent({ city: 'Mumbai' }),
      finance: mkFinance(),
      now: NOW,
    })

    expect(res.differentCity).toBe(true)
    expect(res.totalScore).toBe(0)
  })
})

describe('Strict safety caps (MahaRERA and Financial red flags)', () => {
  it('caps score at 35% for unregistered or revoked MahaRERA projects', () => {
    const revoked = scoreProperty(
      mkProject({ reraSummary: mkSummary({ status: 'Revoked' }) }),
      { intent: mkIntent(), finance: mkFinance(), now: NOW },
    )
    expect(revoked.totalScore).toBeLessThanOrEqual(35)
    expect(revoked.appliedCap?.code).toBe('rera_revoked_or_unregistered')
    expect(revoked.uncappedScore).toBeGreaterThan(revoked.totalScore)

    const unregistered = scoreProperty(
      mkProject({ reraStatus: 'not_registered', reraSummary: null }),
      { intent: mkIntent(), now: NOW },
    )
    expect(unregistered.totalScore).toBeLessThanOrEqual(35)
    expect(unregistered.appliedCap?.code).toBe('rera_revoked_or_unregistered')
  })

  it('caps score at 42% when MahaRERA litigation has an active injunction', () => {
    const res = scoreProperty(
      mkProject({
        litigation: true,
        reraSummary: mkSummary({ litigationsCount: 1, hasInjunction: true }),
      }),
      { intent: mkIntent(), finance: mkFinance(), now: NOW },
    )

    expect(res.totalScore).toBeLessThanOrEqual(42)
    expect(res.appliedCap?.code).toBe('active_injunction')
  })

  it('caps score at 45% when MahaRERA registration is Lapsed or Under Abeyance', () => {
    const lapsed = scoreProperty(
      mkProject({ reraSummary: mkSummary({ status: 'Lapsed' }) }),
      { intent: mkIntent(), now: NOW },
    )
    expect(lapsed.totalScore).toBeLessThanOrEqual(45)
    expect(lapsed.appliedCap?.code).toBe('rera_lapsed_or_abeyance')
  })

  it('caps score at 45% when buyer is not eligible for a loan', () => {
    const poorCredit = mkFinance({ creditBand: 'poor' })
    const res = scoreProperty(mkProject(), {
      intent: mkIntent(),
      finance: poorCredit,
      now: NOW,
    })

    expect(res.fundingPlan?.verdict).toBe('not_eligible')
    expect(res.totalScore).toBeLessThanOrEqual(45)
    expect(res.appliedCap?.code).toBe('loan_not_eligible')
  })

  it('flags upfront cash shortfall as a warning and reduces score proportionally without flattening all projects to 55%', () => {
    // 80L unit → ~92L all-in, ~60L loan → ~32L cash needed.
    const ready = scoreProperty(mkProject(), {
      intent: mkIntent(),
      finance: mkFinance({ savings: 4_500_000 }),
      now: NOW,
    })
    const moderateShort = scoreProperty(mkProject(), {
      intent: mkIntent(),
      finance: mkFinance({ savings: 2_800_000 }),
      now: NOW,
    })
    const majorShort = scoreProperty(mkProject(), {
      intent: mkIntent(),
      finance: mkFinance({ savings: 1_000_000 }),
      now: NOW,
    })

    expect(majorShort.fundingPlan?.verdict).toBe('short')
    expect(majorShort.safetyCaps.some((c) => c.code === 'major_cash_shortfall')).toBe(true)
    expect(majorShort.appliedCap).toBeNull()

    expect(moderateShort.fundingPlan?.verdict).toBe('short')
    expect(moderateShort.safetyCaps.some((c) => c.code === 'moderate_cash_shortfall')).toBe(true)
    expect(moderateShort.appliedCap).toBeNull()

    // Scores remain differentiated instead of collapsing to a flat 55%
    expect(ready.totalScore).toBeGreaterThan(moderateShort.totalScore)
    expect(moderateShort.totalScore).toBeGreaterThan(majorShort.totalScore)
    expect(majorShort.totalScore).toBeGreaterThan(55)
  })

  it('omits upfront cash shortfall cap when savings has not been entered (savings = 0)', () => {
    const noSavings = scoreProperty(mkProject(), {
      intent: mkIntent(),
      finance: mkFinance({ savings: 0 }),
      now: NOW,
    })
    expect(noSavings.appliedCap).toBeNull()
    expect(noSavings.totalScore).toBeGreaterThan(55)
    const fundingFactor = noSavings.pillars.financial.factors.find((f) => f.key === 'fundingReadiness')
    expect(fundingFactor?.specified).toBe(false)
    expect(fundingFactor?.weight).toBe(0)
  })

  it('caps score at 62% for severe delivery delay risk', () => {
    const delayed = scoreProperty(
      mkProject({
        possessionDate: '2026-12-31',
        reraPossessionDate: '2026-12-31',
        constructionPercent: 35,
        reraSummary: mkSummary({
          revisedCompletionDate: '2026-12-31',
          constructionPct: 35,
        }),
      }),
      { intent: mkIntent(), finance: mkFinance(), now: NOW },
    )

    expect(delayed.totalScore).toBeLessThanOrEqual(62)
    expect(delayed.appliedCap?.code).toBe('severe_delay_risk')
  })

  it('enforces the strictest cap when multiple red flags co-occur', () => {
    const risky = scoreProperty(
      mkProject({
        reraSummary: mkSummary({
          status: 'Revoked',
          hasInjunction: true,
          litigationsCount: 2,
          escalatedComplaintsCount: 3,
        }),
      }),
      {
        intent: mkIntent(),
        finance: mkFinance({ savings: 500_000 }),
        now: NOW,
      },
    )

    expect(risky.safetyCaps.length).toBeGreaterThanOrEqual(3)
    expect(risky.appliedCap?.cap).toBe(35)
    expect(risky.totalScore).toBeLessThanOrEqual(35)
  })
})

describe('MahaRERA deep signals & multi-phase summary aggregation', () => {
  it('penalises cost-incurred overshoot ahead of physical work done and rewards clean records', () => {
    const disciplined = scoreProperty(
      mkProject({
        reraSummary: mkSummary({ costIncurredRatio: 0.52, financialWorkDonePct: 55 }),
      }),
      { now: NOW },
    )
    const overrun = scoreProperty(
      mkProject({
        reraSummary: mkSummary({ costIncurredRatio: 0.92, financialWorkDonePct: 45 }),
      }),
      { now: NOW },
    )

    expect(disciplined.pillars.maharera.score).toBeGreaterThan(overrun.pillars.maharera.score)
  })

  it('preserves worst status and injunctions when aggregating multi-phase RERA summaries', () => {
    const phase1 = summarizeReraDbRow({
      rera_id: 'p52100000001',
      status: 'Active',
      original_completion_date: '2027-06-30',
      revised_completion_date: '2027-06-30',
      total_units: 100,
      sold_units: 80,
      complaints_count: 1,
      litigations_count: 0,
      construction_pct: 80,
    })
    const phase2 = summarizeReraDbRow({
      rera_id: 'p52100000002',
      status: 'Lapsed',
      original_completion_date: '2026-06-30',
      revised_completion_date: '2028-06-30',
      total_units: 100,
      sold_units: 40,
      complaints_count: 3,
      litigations_count: 1,
      construction_pct: 40,
      dossier: {
        litigations: [
          {
            id: 'lit-1',
            courtName: 'Bombay HC',
            divisionBench: '',
            city: 'Pune',
            caseNumber: '123',
            year: 2025,
            caseType: 'Civil',
            injunctionPassed: true,
          },
        ],
      },
    })

    const combined = aggregateReraSummaries([phase1, phase2])!
    expect(combined.status).toBe('Lapsed')
    expect(combined.hasInjunction).toBe(true)
    expect(combined.totalUnits).toBe(200)
    expect(combined.soldUnits).toBe(120)
    expect(combined.salesPct).toBe(60)
    expect(combined.complaintsCount).toBe(4)
    expect(combined.extensionMonths).toBeGreaterThanOrEqual(24)
  })

  it('summarizes a full ReraProjectDossier including escalated complaints and financial ratios', () => {
    const dossier = {
      reraId: 'p52100099999',
      mahareraViewId: 1,
      name: 'Sample',
      status: 'Active',
      mahareraCurrentStatus: 'Active',
      projectType: 'Residential',
      acknowledgementNo: 'ACK',
      registrationDate: '2023-01-01',
      originalCompletionDate: '2026-01-01',
      revisedCompletionDate: '2027-01-01',
      trackingTier: 'weekly',
      lastSyncedAt: '2026-05-01T00:00:00Z',
      trackingSince: null,
      subscriberCount: 0,
      sourceLabel: 'Test',
      officialMahaReraUrl: 'https://example.com',
      isSampleData: false,
      fieldCompleteness: 'full',
      builderBrand: 'Test',
      builderSlug: 'test',
      promoterRawName: 'Test',
      promoterOrgType: 'LLP',
      promoterAddress: 'Pune',
      land: {
        ulbType: 'PMC',
        landAreaSqm: 5000,
        proposedLandAreaSqm: 5000,
        plotNumber: '1',
        aggregateAreaSqm: 5000,
        totalPermissibleFsiSqm: 10000,
        proposedBuiltUpAreaSqm: 9000,
      },
      address: {
        addressLine: 'A',
        street: 'B',
        locality: 'Baner',
        village: 'Baner',
        taluka: 'Haveli',
        district: 'Pune',
        state: 'MH',
        pincode: '411045',
      },
      boundaries: { east: '', west: '', north: '', south: '' },
      geo: { latitude: 18.5, longitude: 73.7, isValid: true },
      totalBuildings: 1,
      totalUnits: 120,
      soldUnits: 90,
      constructionProgress: [
        {
          buildingName: 'A',
          wingName: '1',
          overallMilestonePct: 72,
          architectName: 'X',
          architectCoaNo: 'Y',
          activities: [],
        },
      ],
      changelog: [
        {
          id: 'ev1',
          date: '2026-04-01',
          detectedAt: '2026-04-01T00:00:00Z',
          category: 'LEGAL',
          severity: 'critical',
          summary: 'New order',
        },
      ],
      buildings: [],
      floorSummary: [],
      parking: [],
      sales: [],
      financials: {
        engineerName: '',
        engineerLicenseNo: '',
        buildingCosts: [
          {
            buildingName: 'A',
            estimatedCostInr: 100_000_000,
            costIncurredInr: 70_000_000,
            workDonePct: 72,
            balanceCostInr: 30_000_000,
          },
        ],
        developmentCost: {
          estimatedCostInr: 0,
          costIncurredInr: 0,
          workDonePct: 0,
          balanceCostInr: 0,
        },
        designatedBank: {
          bankName: 'SBI',
          branchName: 'Pune',
          bankAddress: '',
          accountStatusNote: '',
        },
        encumbrances: [],
      },
      litigations: [],
      documents: [
        {
          id: 'd1',
          category: 'Legal',
          documentName: 'Title',
          description: '',
          fileName: 'a.pdf',
          uploadDate: '2025-01-01',
          dmsRefNo: '1',
        },
        {
          id: 'd2',
          category: 'Approvals',
          documentName: 'CC',
          description: '',
          fileName: 'b.pdf',
          uploadDate: '2025-01-01',
          dmsRefNo: '2',
        },
      ],
      professionals: [],
      sroMemberships: [],
      complaints: [
        {
          id: 'c1',
          complaintNo: 'CC1',
          complaintType: 'Non-Compliance',
          complainantRole: 'Buyer',
          complainantLabel: 'Buyer',
          respondentLabel: 'Promoter',
          filingDate: '2025-06-01',
          status: 'Pending',
          isEscalated: true,
        },
      ],
    } satisfies ReraProjectDossier

    const summary = summarizeReraDossier(dossier)
    expect(summary.reraId).toBe('P52100099999')
    expect(summary.extensionMonths).toBe(12)
    expect(summary.salesPct).toBe(75)
    expect(summary.constructionPct).toBe(72)
    expect(summary.costIncurredRatio).toBe(0.7)
    expect(summary.financialWorkDonePct).toBe(72)
    expect(summary.escalatedComplaintsCount).toBe(1)
    expect(summary.statutoryDocCategories).toBe(2)
    expect(summary.criticalChangelogCount).toBe(1)
  })
})

describe('Ranking & per-unit scoring across users', () => {
  it('ranks properties meaningfully for guests (strong RERA + good value beats risky/overpriced)', () => {
    const great = mkProject({
      id: 'great',
      unitConfigs: [mkUnit({ price: 7_500_000, pricePerSqFt: 8_333 })],
      reraSummary: mkSummary({ status: 'Active', extensionMonths: 0, complaintsCount: 0 }),
    })
    const average = mkProject({
      id: 'average',
      unitConfigs: [mkUnit({ price: 9_800_000, pricePerSqFt: 10_889 })],
      reraSummary: mkSummary({ extensionMonths: 10, complaintsCount: 2 }),
      bankApprovals: [],
    })
    const risky = mkProject({
      id: 'risky',
      unitConfigs: [mkUnit({ price: 7_200_000, pricePerSqFt: 8_000 })],
      reraSummary: mkSummary({ status: 'Lapsed', litigationsCount: 2, hasInjunction: true }),
    })

    const ranked = rankProperties([risky, average, great], { now: NOW })
    expect(ranked.map((r) => r.id)).toEqual(['great', 'average', 'risky'])
    expect(ranked[0].percent).toBeGreaterThan(ranked[1].percent)
    expect(ranked[1].percent).toBeGreaterThan(ranked[2].percent)
  })

  it('rankProjectsUnified works for guests and matches scoreProjectCatalog', () => {
    const projects = [
      mkProject({ id: 'a', reraSummary: mkSummary({ status: 'Active' }) }),
      mkProject({ id: 'b', reraSummary: mkSummary({ status: 'Revoked' }) }),
    ]
    const { scoreMap, breakdownMap } = scoreProjectCatalog(projects, { now: NOW })
    const unified = rankProjectsUnified(projects, { precomputed: breakdownMap, now: NOW })

    expect(unified).toHaveLength(2)
    expect(unified[0].id).toBe('a')
    expect(unified[0].percent).toBe(scoreMap.get('a'))
    expect(unified[1].percent).toBeLessThanOrEqual(35)
  })

  it('scorePropertyUnit distinguishes affordable vs unaffordable units inside the same project', () => {
    const small = mkUnit({ id: 'u2', type: '2BHK', area: 900, price: 8_000_000, pricePerSqFt: 8_889 })
    const penthouse = mkUnit({ id: 'u4', type: '4BHK', area: 2_400, price: 32_000_000, pricePerSqFt: 13_333 })
    const proj = mkProject({ unitConfigs: [small, penthouse] })

    const s2 = scorePropertyUnit(proj, small, { intent: mkIntent(), finance: mkFinance(), now: NOW })
    const s4 = scorePropertyUnit(proj, penthouse, { intent: mkIntent(), finance: mkFinance(), now: NOW })

    expect(s2.percent).toBeGreaterThan(s4.percent)
    expect(s2.budgetFit).toBe('within')
    expect(s4.budgetFit).toBe('over')
    expect(s4.breakdown.safetyCaps.length).toBeGreaterThan(0)
  })
})

describe('Missing data omission (un-added bank approvals and un-added MahaRERA)', () => {
  it('omits Bank approvals & liquidity when no bank approvals or payment plans are added', () => {
    const project = mkProject({
      bankApprovals: [],
      paymentPlans: [],
      reraSummary: null,
    })

    const res = scoreProperty(project, { intent: mkIntent(), now: NOW })
    const bankFactor = res.pillars.financial.factors.find((f) => f.key === 'bankFinancing')

    expect(bankFactor?.specified).toBe(false)
    expect(bankFactor?.weight).toBe(0)
    // Remaining financial factors renormalize to 100%
    const finWeightSum = res.pillars.financial.factors.reduce((s, f) => s + f.weight, 0)
    expect(Math.round(finWeightSum)).toBe(100)
  })

  it('omits the MahaRERA pillar and renormalizes weights when no MahaRERA dossier is added', () => {
    const project = mkProject({
      reraSummary: null,
      reraStatus: 'registered',
      litigation: false,
      bankApprovals: [],
      paymentPlans: [],
    })

    const briefRes = scoreProperty(project, { intent: mkIntent(), now: NOW })
    expect(briefRes.pillars.maharera.active).toBe(false)
    expect(briefRes.pillars.maharera.weight).toBe(0)
    expect(briefRes.pillars.maharera.factors).toEqual([])
    expect(briefRes.pillars.preferences.weight).toBe(80)
    expect(briefRes.pillars.financial.weight).toBe(20)

    const guestRes = scoreProperty(project, { now: NOW })
    expect(guestRes.pillars.maharera.active).toBe(false)
    expect(guestRes.pillars.financial.active).toBe(true)
    expect(guestRes.pillars.financial.weight).toBe(100)
  })

  it('still flags explicit RERA/litigation red flags without fabricating placeholder rows', () => {
    const project = mkProject({
      reraSummary: null,
      reraStatus: 'not_registered',
      litigation: true,
      constructionPercent: 0,
      builderCompletedProjects: undefined,
      builderYearsExperience: undefined,
    })

    const res = scoreProperty(project, { intent: mkIntent(), now: NOW })
    expect(res.pillars.maharera.active).toBe(true)
    expect(res.totalScore).toBeLessThanOrEqual(35)
    expect(res.appliedCap?.code).toBe('rera_revoked_or_unregistered')

    const specifiedKeys = res.pillars.maharera.factors
      .filter((f) => f.specified)
      .map((f) => f.key)
    expect(specifiedKeys).toEqual(['reraStanding', 'legalRecord'])
  })

  it('omits Sales velocity & execution and redistributes weights when MahaRERA dossier lacks sales/financial/doc data', () => {
    const partial = mkProject({
      reraSummary: mkSummary({
        fieldCompleteness: 'partial',
        salesPct: null,
        soldUnits: null,
        totalUnits: null,
        costIncurredRatio: null,
        financialWorkDonePct: null,
        statutoryDocCategories: 0,
        encumbranceCount: 0,
      }),
    })

    const res = scoreProperty(partial, { intent: mkIntent(), now: NOW })
    const execFactor = res.pillars.maharera.factors.find((f) => f.key === 'executionTrust')
    expect(execFactor?.specified).toBe(false)
    expect(execFactor?.weight).toBe(0)
    const standing = res.pillars.maharera.factors.find((f) => f.key === 'reraStanding')
    const delivery = res.pillars.maharera.factors.find((f) => f.key === 'deliveryHealth')
    const totalWeight = res.pillars.maharera.factors.reduce((sum, f) => sum + f.weight, 0)
    expect(totalWeight).toBeCloseTo(100, 1)
    expect(standing?.weight).toBeGreaterThan(28)
    expect(delivery?.weight).toBeGreaterThan(26)
  })
})

describe('getPropertyScoreTier', () => {
  it('maps score bands to distinctive tier labels', () => {
    expect(getPropertyScoreTier(98)).toEqual({ label: 'Prime Pick', tone: 'success' })
    expect(getPropertyScoreTier(85)).toEqual({ label: 'Prime Pick', tone: 'success' })
    expect(getPropertyScoreTier(78)).toEqual({ label: 'Smart Pick', tone: 'success' })
    expect(getPropertyScoreTier(62)).toEqual({ label: 'Solid Option', tone: 'warning' })
    expect(getPropertyScoreTier(40)).toEqual({ label: 'Trade-off', tone: 'neutral' })
    expect(getPropertyScoreTier(20)).toEqual({ label: 'Low Priority', tone: 'danger' })
  })

  it('uses Risk Alert and Review Flag when a safety cap is applied', () => {
    expect(getPropertyScoreTier(35, true)).toEqual({ label: 'Risk Alert', tone: 'danger' })
    expect(getPropertyScoreTier(55, true)).toEqual({ label: 'Review Flag', tone: 'warning' })
  })
})


