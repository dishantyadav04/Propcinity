import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import {
  FINANCE_DEFAULTS, balanceAfter, buildOffers, constructionCarry, deriveRiskFlags, emiExact,
  interestPaidInFirst, isApprovedBy, quoteProducts, loanFromEmi, maxAffordablePrice, maxTenureMonths, planFunding,
  processingFee, rateForProfile, rateShock, simulatePrepayment, type BankProduct, type FinanceProfile,
} from '@/lib/finance-engine'

const unit = (o: Partial<UnitConfig> = {}): UnitConfig => ({
  id: 'u1', type: '2BHK', area: 800, price: 6_000_000, priceIsPlus: false, pricePerSqFt: 7500, parking: 0, ...o,
})

const project = (o: Partial<Project> = {}): Project => ({
  id: 'p1', slug: 'p1', name: 'P', builderName: 'B', location: 'Baner', city: 'Pune', lat: 0, lng: 0,
  tagline: '', description: '', reraStatus: 'registered', reraId: 'P1', possessionDate: '2028-06-30',
  unitConfigs: [], pros: [], cons: [], amenities: [], images: [], constructionStatus: 'under_construction',
  constructionPercent: 30, litigation: false, isPublished: true, ...o,
} as Project)

const profile = (o: Partial<FinanceProfile> = {}): FinanceProfile => ({
  monthlyIncome: 200_000, existingEmis: 0, age: 32, employment: 'salaried', savings: 2_500_000, creditBand: 'good', ...o,
})

// Demo values only. Never use these as real bank rates.
const demoBank = (o: Partial<BankProduct> = {}): BankProduct => ({
  id: 'b1', bankName: 'Demo Bank A', rateByBand: { excellent: 8.4, good: 8.6, fair: 9.2 },
  processingFeePct: 0.5, processingFeeMin: 5000, processingFeeMax: 25000, rateAsOf: '2026-12-01', ...o,
})

describe('loan maths', () => {
  it('loanFromEmi inverts emiExact', () => {
    const emi = emiExact(5_000_000, 8.5, 240)
    expect(loanFromEmi(emi, 8.5, 240)).toBeCloseTo(5_000_000, 0)
  })
  it('handles zero rate and bad input', () => {
    expect(emiExact(1_200_000, 0, 120)).toBe(10_000)
    expect(loanFromEmi(10_000, 0, 120)).toBe(1_200_000)
    expect(emiExact(0, 8, 120)).toBe(0)
    expect(loanFromEmi(-1, 8, 120)).toBe(0)
  })
  it('balance goes to zero at maturity and interest is positive', () => {
    expect(balanceAfter(5_000_000, 8.5, 240, 240)).toBeCloseTo(0, 0)
    expect(balanceAfter(5_000_000, 8.5, 240, 0)).toBeCloseTo(5_000_000, 0)
    expect(interestPaidInFirst(5_000_000, 8.5, 240, 84)).toBeGreaterThan(0)
  })
  it('interest over the whole tenure equals emi * n - principal', () => {
    const total = interestPaidInFirst(1_000_000, 9, 120, 120)
    expect(total).toBeCloseTo(emiExact(1_000_000, 9, 120) * 120 - 1_000_000, 0)
  })
})

describe('tenure and eligibility', () => {
  it('caps tenure by age at maturity', () => {
    expect(maxTenureMonths(profile({ age: 28 }))).toBe(30 * 12)
    expect(maxTenureMonths(profile({ age: 32 }))).toBe(28 * 12)
    expect(maxTenureMonths(profile({ age: 50 }))).toBe(10 * 12)
    expect(maxTenureMonths(profile({ age: 50, employment: 'self_employed' }))).toBe(15 * 12)
    expect(maxTenureMonths(profile({ age: 60 }))).toBe(0)
    expect(maxTenureMonths(profile({ age: 19 }))).toBe(0)
  })
  it('plans a ready case when income and savings are strong', () => {
    const plan = planFunding(project(), unit(), profile({ monthlyIncome: 400_000 }), { ratePct: 8.5, tenureYears: 20 })
    expect(plan.bindingLimit).toBe('ltv')
    expect(plan.eligibleLoan).toBe(plan.ltvLoan)
    expect(plan.verdict).toBe('ready')
  })
  it('is income-bound for a low income and reports a shortfall', () => {
    const plan = planFunding(project(), unit(), profile({ monthlyIncome: 60_000, savings: 800_000 }), { ratePct: 8.5, tenureYears: 20 })
    expect(plan.bindingLimit).toBe('income')
    expect(plan.eligibleLoan).toBeLessThan(plan.ltvLoan)
    expect(plan.verdict).toBe('short')
    expect(plan.surplus).toBeLessThan(0)
  })
  it('existing EMIs reduce the eligible loan', () => {
    const a = planFunding(project(), unit(), profile({ monthlyIncome: 80_000 }), { ratePct: 8.5, tenureYears: 20 })
    const b = planFunding(project(), unit(), profile({ monthlyIncome: 80_000, existingEmis: 20_000 }), { ratePct: 8.5, tenureYears: 20 })
    expect(b.incomeLoan).toBeLessThan(a.incomeLoan)
  })
  it('co-applicant income raises eligibility', () => {
    const a = planFunding(project(), unit(), profile({ monthlyIncome: 60_000 }), { ratePct: 8.5, tenureYears: 20 })
    const b = planFunding(project(), unit(), profile({ monthlyIncome: 60_000, coApplicantIncome: 40_000 }), { ratePct: 8.5, tenureYears: 20 })
    expect(b.incomeLoan).toBeGreaterThan(a.incomeLoan)
  })
  it('poor credit or no tenure left is not eligible', () => {
    expect(planFunding(project(), unit(), profile({ creditBand: 'poor' }), { ratePct: 8.5, tenureYears: 20 }).verdict).toBe('not_eligible')
    const old = planFunding(project(), unit(), profile({ age: 61 }), { ratePct: 8.5, tenureYears: 20 })
    expect(old.verdict).toBe('not_eligible')
    expect(old.bindingLimit).toBe('tenure')
  })
  it('maxAffordablePrice grows with savings and income', () => {
    const base = maxAffordablePrice(profile(), { ratePct: 8.5, tenureYears: 20 })
    expect(base).toBeGreaterThan(0)
    expect(maxAffordablePrice(profile({ savings: 5_000_000 }), { ratePct: 8.5, tenureYears: 20 })).toBeGreaterThan(base)
    const rich = { savings: 50_000_000 }
    expect(maxAffordablePrice(profile({ ...rich, monthlyIncome: 200_000 }), { ratePct: 8.5, tenureYears: 20 }))
      .toBeGreaterThan(maxAffordablePrice(profile({ ...rich, monthlyIncome: 100_000 }), { ratePct: 8.5, tenureYears: 20 }))
    expect(maxAffordablePrice(profile({ age: 61 }), { ratePct: 8.5, tenureYears: 20 })).toBe(0)
  })
})

describe('bank offers', () => {
  const prof = profile({ monthlyIncome: 300_000 })
  const plan = () => planFunding(project(), unit(), prof, { ratePct: 8.5, tenureYears: 20 })

  it('applies rate by band and the self-employed premium', () => {
    expect(rateForProfile(profile({ creditBand: 'good' }), demoBank())).toBe(8.6)
    expect(rateForProfile(profile({ creditBand: 'poor' }), demoBank())).toBeNull()
    expect(rateForProfile(profile({ creditBand: 'unknown' }), demoBank())).toBe(8.6)
    expect(rateForProfile(profile({ employment: 'self_employed' }), demoBank({ selfEmployedPremiumPct: 0.25 }))).toBe(8.85)
  })
  it('clamps processing fee between min and max and adds GST', () => {
    expect(processingFee(100_000, demoBank())).toBe(Math.round(5000 * 1.18))
    expect(processingFee(100_000_000, demoBank())).toBe(Math.round(25000 * 1.18))
  })
  it('matches bank approvals by name and alias, null when none listed', () => {
    const p = project({ bankApprovals: [{ bankName: 'Demo Bank A Ltd' }] })
    expect(isApprovedBy(p, demoBank())).toBe(true)
    expect(isApprovedBy(p, demoBank({ id: 'b2', bankName: 'Other Bank' }))).toBe(false)
    expect(isApprovedBy(p, demoBank({ id: 'b3', bankName: 'Zed', aliases: ['demo bank a'] }))).toBe(true)
    expect(isApprovedBy(project(), demoBank())).toBeNull()
  })
  it('ranks approved, fundable, cheapest first and reports skipped banks', () => {
    const p = project({ bankApprovals: [{ bankName: 'Demo Bank B' }] })
    const { offers, skipped } = buildOffers(p, plan(), prof, [
      demoBank({ id: 'a', bankName: 'Demo Bank A', rateByBand: { good: 8.2 } }),
      demoBank({ id: 'b', bankName: 'Demo Bank B', rateByBand: { good: 8.8 } }),
      demoBank({ id: 'c', bankName: 'Demo Bank C', rateByBand: { excellent: 8.0 } }),
    ])
    expect(offers.map((o) => o.productId)).toEqual(['b', 'a'])
    expect(skipped).toEqual([{ bankName: 'Demo Bank C', reason: 'Not offered for your credit score band' }])
  })
  it('flags a bank that cannot fund the full loan and sorts it last', () => {
    const { offers } = buildOffers(project(), plan(), prof, [
      demoBank({ id: 'cap', bankName: 'Capped', rateByBand: { good: 7.5 }, maxLtvPct: 50 }),
      demoBank({ id: 'full', bankName: 'Full', rateByBand: { good: 9.0 } }),
    ])
    expect(offers[0].productId).toBe('full')
    expect(offers[1].canFundFull).toBe(false)
  })
  it('skips banks over the minimum income', () => {
    const { offers, skipped } = buildOffers(project(), plan(), prof, [demoBank({ minIncomeMonthly: 1_000_000 })])
    expect(offers).toHaveLength(0)
    expect(skipped[0].reason).toMatch(/minimum income/)
  })
})

describe('quoteProducts', () => {
  it('compares banks on one loan, sorted by cost, and marks income fit', () => {
    const prof = profile({ monthlyIncome: 100_000 })
    const { quotes, skipped } = quoteProducts(4_000_000, 20, prof, [
      demoBank({ id: 'hi', bankName: 'Hi', rateByBand: { good: 9.4 } }),
      demoBank({ id: 'lo', bankName: 'Lo', rateByBand: { good: 8.4 } }),
      demoBank({ id: 'x', bankName: 'X', rateByBand: { excellent: 8.0 } }),
    ])
    expect(quotes.map((q) => q.productId)).toEqual(['lo', 'hi'])
    expect(quotes[0].withinIncome).toBe(true)
    expect(skipped).toHaveLength(1)
    expect(quoteProducts(9_000_000, 20, prof, [demoBank()]).quotes[0].withinIncome).toBe(false)
    expect(quoteProducts(4_000_000, 20, profile({ age: 61 }), [demoBank()]).quotes).toHaveLength(0)
  })
})

describe('scenarios', () => {
  it('prepayment saves months and interest', () => {
    const r = simulatePrepayment(5_000_000, 8.5, 240, 10_000)
    expect(r.monthsSaved).toBeGreaterThan(0)
    expect(r.interestSaved).toBeGreaterThan(0)
    expect(r.newTenureMonths).toBe(240 - r.monthsSaved)
    expect(simulatePrepayment(5_000_000, 8.5, 240, 0)).toMatchObject({ monthsSaved: 0 })
  })
  it('a lump sum helps and a rate shock raises the EMI', () => {
    expect(simulatePrepayment(5_000_000, 8.5, 240, 0, 500_000).interestSaved).toBeGreaterThan(0)
    const plan = planFunding(project(), unit(), profile({ monthlyIncome: 300_000 }), { ratePct: 8.5, tenureYears: 20 })
    expect(rateShock(plan, 1).emiIncrease).toBeGreaterThan(0)
  })
})

describe('construction carry', () => {
  const now = new Date('2026-12-13')
  it('is null for ready-to-move projects', () => {
    expect(constructionCarry(project({ constructionStatus: 'ready_to_move' }), 5_000_000, 8.5, profile(), now)).toBeNull()
  })
  it('prefers the RERA possession date and computes pre-EMI and delay stress', () => {
    const c = constructionCarry(project({ reraPossessionDate: '2027-12-31', constructionPercent: 40 }), 5_000_000, 8.4, profile({ monthlyRent: 30_000 }), now)!
    expect(c.possessionSource).toBe('rera')
    expect(c.monthsToPossession).toBe(12)
    expect(c.preEmiNow).toBe(Math.round(5_000_000 * 0.4 * 0.084 / 12))
    expect(c.preEmiAtPossession).toBe(Math.round(5_000_000 * 0.084 / 12))
    expect(c.totalRent).toBe(12 * 30_000)
    expect(c.totalCarry).toBe(c.totalPreEmi + c.totalRent)
    expect(c.delayStress.map((d) => d.months)).toEqual([6, 12])
    expect(c.delayStress[1].extraCost).toBe(Math.round(12 * (5_000_000 * 0.084 / 12 + 30_000)))
  })
  it('returns null when no possession date parses', () => {
    expect(constructionCarry(project({ possessionDate: 'soon', reraPossessionDate: undefined }), 5_000_000, 8.5, profile(), now)).toBeNull()
  })
})

describe('risk flags', () => {
  const now = new Date('2026-12-13')
  it('is unknown when RERA data is absent', () => {
    const r = deriveRiskFlags(project({ reraStatus: null, bankApprovals: [{ bankName: 'X' }] }), now)
    expect(r.level).toBe('unknown')
  })
  it('blocks on unregistered or expired RERA', () => {
    expect(deriveRiskFlags(project({ reraStatus: 'not_registered' }), now).level).toBe('blocked')
    expect(deriveRiskFlags(project({ reraStatus: 'expired' }), now).level).toBe('blocked')
  })
  it('is clear for a clean registered project', () => {
    const r = deriveRiskFlags(project({ bankApprovals: [{ bankName: 'X' }], commencementCertificate: true }), now)
    expect(r.level).toBe('clear')
  })
  it('warns on litigation, expiry before possession and RERA date drift', () => {
    const r = deriveRiskFlags(project({
      litigation: true, bankApprovals: [{ bankName: 'X' }],
      reraExpiry: '2027-01-01', reraPossessionDate: '2027-12-31', possessionDate: '2028-06-30',
    }), now)
    expect(r.level).toBe('caution')
    expect(r.flags.map((f) => f.code)).toEqual(expect.arrayContaining(['litigation', 'rera_expires_before_possession', 'possession_after_rera']))
  })
  it('warns on missing OC for ready homes and on likely delay', () => {
    expect(deriveRiskFlags(project({ constructionStatus: 'ready_to_move', occupancyCertificate: false }), now).flags.map((f) => f.code)).toContain('no_oc')
    expect(deriveRiskFlags(project({ possessionDate: '2027-06-30', constructionPercent: 40 }), now).flags.map((f) => f.code)).toContain('delay_risk')
  })
})

describe('defaults', () => {
  it('has sane assumptions', () => {
    expect(FINANCE_DEFAULTS.foirByBand.poor).toBe(0)
    expect(FINANCE_DEFAULTS.maxTenureYears).toBe(30)
  })
})
