import type { Project, UnitConfig } from '@/types/project'
import { computeCost, COST_DEFAULTS, ltvForPrice, type CostBreakdown } from './cost-of-ownership'
import { calculateEMI } from './finance-calculations'

/**
 * Pure finance engine. No React, no Supabase, no Date.now() inside (pass `now`).
 * Every number here is an ESTIMATE. Rates, FOIR limits and age caps are assumptions
 * that must be VERIFIED against current bank policy before launch.
 */

// ---------------------------------------------------------------- types

export type EmploymentType = 'salaried' | 'self_employed'
/** excellent 750+, good 700-749, fair 650-699, poor below 650 */
export type CreditBand = 'excellent' | 'good' | 'fair' | 'poor' | 'unknown'

export interface FinanceProfile {
  monthlyIncome: number
  coApplicantIncome?: number
  existingEmis: number
  age: number
  employment: EmploymentType
  savings: number
  creditBand: CreditBand
  monthlyRent?: number
}

export const FINANCE_DEFAULTS = {
  /** Share of income a bank lets go to EMIs, by credit band. VERIFY. */
  foirByBand: { excellent: 0.5, good: 0.45, fair: 0.4, poor: 0, unknown: 0.45 } as Record<CreditBand, number>,
  maxTenureYears: 30,
  /** Age at loan maturity. VERIFY per bank. */
  maxAgeAtMaturity: { salaried: 60, self_employed: 65 } as Record<EmploymentType, number>,
  minAge: 21,
  processingFeeGstPct: 18,
  holdingYears: 7,
  delayStressMonths: [6, 12] as const,
  /** Cash buffer, as a share of all-in cost, below which a funded plan is called "tight". */
  tightBufferPct: 0.03,
}
export type FinanceAssumptions = typeof FINANCE_DEFAULTS

// ---------------------------------------------------------------- loan maths

function monthlyRate(ratePct: number): number {
  return ratePct / 12 / 100
}

/** Unrounded EMI (calculateEMI rounds, which drifts when used inside simulations). */
export function emiExact(principal: number, ratePct: number, months: number): number {
  const n = Math.round(months)
  if (!(principal > 0) || !(n > 0)) return 0
  const r = monthlyRate(ratePct)
  if (r <= 0) return principal / n
  const f = Math.pow(1 + r, n)
  return (principal * r * f) / (f - 1)
}

/** Largest principal whose EMI is at most `emi`. Inverse of emiExact. */
export function loanFromEmi(emi: number, ratePct: number, months: number): number {
  const n = Math.round(months)
  if (!(emi > 0) || !(n > 0)) return 0
  const r = monthlyRate(ratePct)
  if (r <= 0) return emi * n
  return (emi * (1 - Math.pow(1 + r, -n))) / r
}

export function balanceAfter(principal: number, ratePct: number, months: number, paid: number): number {
  const n = Math.round(months)
  const k = Math.min(Math.max(0, Math.round(paid)), n)
  if (!(principal > 0) || n <= 0) return 0
  const r = monthlyRate(ratePct)
  if (r <= 0) return principal * (1 - k / n)
  return (principal * (Math.pow(1 + r, n) - Math.pow(1 + r, k))) / (Math.pow(1 + r, n) - 1)
}

export function interestPaidInFirst(principal: number, ratePct: number, months: number, paid: number): number {
  const k = Math.min(Math.max(0, Math.round(paid)), Math.round(months))
  const emi = emiExact(principal, ratePct, months)
  return Math.max(0, emi * k - (principal - balanceAfter(principal, ratePct, months, k)))
}

// ---------------------------------------------------------------- eligibility

export function maxTenureMonths(profile: FinanceProfile, a: FinanceAssumptions = FINANCE_DEFAULTS): number {
  if (profile.age < a.minAge) return 0
  const yearsToCap = a.maxAgeAtMaturity[profile.employment] - profile.age
  return Math.max(0, Math.floor(Math.min(a.maxTenureYears, yearsToCap))) * 12
}

export function incomeBasedLoan(
  profile: FinanceProfile, ratePct: number, tenureMonths: number, a: FinanceAssumptions = FINANCE_DEFAULTS,
): number {
  const foir = a.foirByBand[profile.creditBand]
  const income = Math.max(0, profile.monthlyIncome) + Math.max(0, profile.coApplicantIncome ?? 0)
  const room = Math.max(0, foir * income - Math.max(0, profile.existingEmis))
  return Math.floor(loanFromEmi(room, ratePct, tenureMonths))
}

export type FundingVerdict = 'ready' | 'tight' | 'short' | 'not_eligible'

export interface FundingPlan {
  cost: CostBreakdown
  ratePct: number
  tenureMonths: number
  ltvLoan: number
  incomeLoan: number
  eligibleLoan: number
  bindingLimit: 'ltv' | 'income' | 'tenure'
  emi: number
  emiToIncome: number | null
  cashNeeded: number
  surplus: number          // savings minus cashNeeded. Negative = shortfall.
  verdict: FundingVerdict
}

export function planFunding(
  project: Project,
  unit: UnitConfig,
  profile: FinanceProfile,
  opts: { ratePct: number; tenureYears: number },
  a: FinanceAssumptions = FINANCE_DEFAULTS,
): FundingPlan {
  const cost = computeCost(project, unit, opts)
  const tenureMonths = Math.min(Math.round(opts.tenureYears * 12), maxTenureMonths(profile, a))
  const ltvLoan = cost.loan
  const incomeLoan = tenureMonths > 0 ? incomeBasedLoan(profile, opts.ratePct, tenureMonths, a) : 0
  const eligibleLoan = Math.max(0, Math.min(ltvLoan, incomeLoan))
  const bindingLimit = tenureMonths === 0 ? 'tenure' : incomeLoan < ltvLoan ? 'income' : 'ltv'
  const emi = calculateEMI(eligibleLoan, opts.ratePct, tenureMonths)
  const income = Math.max(0, profile.monthlyIncome) + Math.max(0, profile.coApplicantIncome ?? 0)
  const emiToIncome = income > 0 ? (emi + Math.max(0, profile.existingEmis)) / income : null
  const cashNeeded = cost.allIn - eligibleLoan
  const surplus = profile.savings - cashNeeded

  let verdict: FundingVerdict
  if (eligibleLoan <= 0) verdict = 'not_eligible'
  else if (surplus < 0) verdict = 'short'
  else if (surplus < cost.allIn * a.tightBufferPct || (emiToIncome ?? 0) > COST_DEFAULTS.foirComfortable) verdict = 'tight'
  else verdict = 'ready'

  return { cost, ratePct: opts.ratePct, tenureMonths, ltvLoan, incomeLoan, eligibleLoan, bindingLimit, emi, emiToIncome, cashNeeded, surplus, verdict }
}

/**
 * Highest property price the profile supports (for the /loans affordability calculator,
 * where no project exists). Uses flat tax percentages from COST_DEFAULTS.
 */
export function maxAffordablePrice(
  profile: FinanceProfile,
  opts: { ratePct: number; tenureYears: number; readyToMove?: boolean },
  a: FinanceAssumptions = FINANCE_DEFAULTS,
): number {
  const months = Math.min(Math.round(opts.tenureYears * 12), maxTenureMonths(profile, a))
  if (months === 0) return 0
  const incomeLoan = incomeBasedLoan(profile, opts.ratePct, months, a)
  const gst = opts.readyToMove ? 0 : COST_DEFAULTS.gstStandardPct
  const pct = (gst + COST_DEFAULTS.stampDutyPct + COST_DEFAULTS.legalAndOtherPct) / 100
  const allIn = (price: number) =>
    price * (1 + pct) + Math.min(price * (COST_DEFAULTS.registrationPct / 100), COST_DEFAULTS.registrationCap)
  const fits = (price: number) => {
    const loan = Math.min(Math.round(price * ltvForPrice(price)), incomeLoan)
    return allIn(price) - loan <= profile.savings
  }
  let lo = 0
  let hi = 500_000_000
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) lo = mid
    else hi = mid
  }
  return Math.floor(lo / 1000) * 1000
}

// ---------------------------------------------------------------- bank offers

export interface BankProduct {
  id: string
  productType?: string
  bankName: string
  bankLogoUrl?: string
  aliases?: string[]
  /** Annual rate % by credit band. A missing band means the bank does not offer to that band. */
  rateByBand: Partial<Record<CreditBand, number>>
  selfEmployedPremiumPct?: number
  womanConcessionPct?: number
  processingFeePct: number
  processingFeeMin?: number
  processingFeeMax?: number
  maxLtvPct?: number
  maxTenureYears?: number
  minIncomeMonthly?: number
  rateAsOf: string
  sourceUrl?: string
  penalCharges?: string
  kfsUrl?: string
}

export interface BankOffer {
  productId: string
  bankName: string
  bankLogoUrl?: string
  ratePct: number
  approvedForProject: boolean | null   // null = the project lists no bank approvals
  canFundFull: boolean
  maxLoan: number
  loan: number
  emi: number
  processingFee: number
  interestOverHolding: number
  totalCostOverHolding: number         // interest during holding period plus processing fee
  rateAsOf: string
  sourceUrl?: string
  penalCharges?: string
  kfsUrl?: string
}

export interface SkippedBank { bankName: string; reason: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function isApprovedBy(project: Pick<Project, 'bankApprovals'>, product: BankProduct): boolean | null {
  const approvals = project.bankApprovals ?? []
  if (approvals.length === 0) return null
  const names = [product.bankName, ...(product.aliases ?? [])].map(norm).filter(Boolean)
  return approvals.some((b) => {
    const n = norm(b.bankName)
    return n.length > 0 && names.some((x) => x === n || x.includes(n) || n.includes(x))
  })
}

export function rateForProfile(profile: FinanceProfile, product: BankProduct): number | null {
  const base = product.rateByBand[profile.creditBand] ?? (profile.creditBand === 'unknown' ? product.rateByBand.good : undefined)
  if (base == null) return null
  const premium = profile.employment === 'self_employed' ? product.selfEmployedPremiumPct ?? 0 : 0
  return Math.round((base + premium) * 100) / 100
}

export function processingFee(loan: number, p: BankProduct, a: FinanceAssumptions = FINANCE_DEFAULTS): number {
  let fee = (loan * p.processingFeePct) / 100
  if (p.processingFeeMin != null) fee = Math.max(fee, p.processingFeeMin)
  if (p.processingFeeMax != null) fee = Math.min(fee, p.processingFeeMax)
  return Math.round(fee * (1 + a.processingFeeGstPct / 100))
}

export function buildOffers(
  project: Pick<Project, 'bankApprovals'>,
  plan: FundingPlan,
  profile: FinanceProfile,
  products: BankProduct[],
  a: FinanceAssumptions = FINANCE_DEFAULTS,
  holdingYears: number = a.holdingYears,
): { offers: BankOffer[]; skipped: SkippedBank[] } {
  const offers: BankOffer[] = []
  const skipped: SkippedBank[] = []
  const target = plan.eligibleLoan
  const income = Math.max(0, profile.monthlyIncome) + Math.max(0, profile.coApplicantIncome ?? 0)
  const profileMonths = maxTenureMonths(profile, a)

  for (const p of products) {
    const rate = rateForProfile(profile, p)
    if (rate == null) { skipped.push({ bankName: p.bankName, reason: 'Not offered for your credit score band' }); continue }
    if (p.minIncomeMonthly && income < p.minIncomeMonthly) { skipped.push({ bankName: p.bankName, reason: 'Below the bank\u2019s minimum income' }); continue }

    const months = Math.min(plan.cost.price > 0 ? Math.round((p.maxTenureYears ?? a.maxTenureYears) * 12) : 0, profileMonths, Math.round(plan.tenureMonths))
    if (months <= 0) { skipped.push({ bankName: p.bankName, reason: 'Tenure not available for your age' }); continue }

    const ltv = Math.min(plan.cost.ltv, p.maxLtvPct != null ? p.maxLtvPct / 100 : 1)
    const maxLoan = Math.max(0, Math.min(Math.round(plan.cost.price * ltv), incomeBasedLoan(profile, rate, months, a)))
    const loan = Math.min(target, maxLoan)
    if (loan <= 0) { skipped.push({ bankName: p.bankName, reason: 'Income does not support a loan at this bank' }); continue }

    const fee = processingFee(loan, p, a)
    const held = Math.min(Math.round(holdingYears * 12), months)
    const interestHeld = Math.round(interestPaidInFirst(loan, rate, months, held))
    offers.push({
      productId: p.id, bankName: p.bankName, bankLogoUrl: p.bankLogoUrl, ratePct: rate,
      approvedForProject: isApprovedBy(project, p),
      canFundFull: loan >= target, maxLoan, loan,
      emi: calculateEMI(loan, rate, months),
      processingFee: fee,
      interestOverHolding: interestHeld,
      totalCostOverHolding: interestHeld + fee,
      rateAsOf: p.rateAsOf, sourceUrl: p.sourceUrl,
    })
  }

  const approvalRank = (o: BankOffer) => (o.approvedForProject === true ? 0 : o.approvedForProject === null ? 1 : 2)
  offers.sort((x, y) =>
    Number(y.canFundFull) - Number(x.canFundFull) ||
    approvalRank(x) - approvalRank(y) ||
    x.totalCostOverHolding - y.totalCostOverHolding)
  return { offers, skipped }
}

/** Bank comparison for a fixed loan amount, with no project involved (used by /loans/compare). */
export interface ProductQuote {
  productId: string
  productType?: string
  bankName: string
  bankLogoUrl?: string
  ratePct: number
  withinIncome: boolean      // false when the profile's income does not support this loan at this bank
  emi: number
  processingFee: number
  interestOverHolding: number
  totalCostOverHolding: number
  rateAsOf: string
  sourceUrl?: string
  penalCharges?: string
  kfsUrl?: string
}

export function quoteProducts(
  loan: number,
  tenureYears: number,
  profile: FinanceProfile,
  products: BankProduct[],
  a: FinanceAssumptions = FINANCE_DEFAULTS,
  holdingYears: number = a.holdingYears,
): { quotes: ProductQuote[]; skipped: SkippedBank[] } {
  const quotes: ProductQuote[] = []
  const skipped: SkippedBank[] = []
  const profileMonths = maxTenureMonths(profile, a)
  for (const p of products) {
    const rate = rateForProfile(profile, p)
    if (rate == null) { skipped.push({ bankName: p.bankName, reason: 'Not offered for your credit score band' }); continue }
    const months = Math.min(Math.round(tenureYears * 12), Math.round((p.maxTenureYears ?? a.maxTenureYears) * 12), profileMonths)
    if (months <= 0 || !(loan > 0)) { skipped.push({ bankName: p.bankName, reason: 'Tenure not available for your age' }); continue }
    const held = Math.min(Math.round(holdingYears * 12), months)
    const interestHeld = Math.round(interestPaidInFirst(loan, rate, months, held))
    const fee = processingFee(loan, p, a)
    quotes.push({
      productId: p.id, productType: p.productType, bankName: p.bankName, bankLogoUrl: p.bankLogoUrl, ratePct: rate,
      withinIncome: loan <= incomeBasedLoan(profile, rate, months, a),
      emi: calculateEMI(loan, rate, months), processingFee: fee,
      interestOverHolding: interestHeld, totalCostOverHolding: interestHeld + fee,
      rateAsOf: p.rateAsOf, sourceUrl: p.sourceUrl,
    })
  }
  quotes.sort((x, y) => x.totalCostOverHolding - y.totalCostOverHolding)
  return { quotes, skipped }
}

// ---------------------------------------------------------------- scenarios

export function simulatePrepayment(
  principal: number, ratePct: number, months: number, extraMonthly: number, lumpSum = 0,
): { monthsSaved: number; interestSaved: number; newTenureMonths: number } {
  const n = Math.round(months)
  if (!(principal > 0) || n <= 0) return { monthsSaved: 0, interestSaved: 0, newTenureMonths: 0 }
  const r = monthlyRate(ratePct)
  const emi = emiExact(principal, ratePct, n)
  const baseInterest = emi * n - principal

  let balance = Math.max(0, principal - Math.max(0, lumpSum))
  let interest = 0
  let m = 0
  while (balance > 0.5 && m < n) {
    const i = balance * r
    interest += i
    balance = Math.max(0, balance - (emi - i) - Math.max(0, extraMonthly))
    m++
  }
  return { monthsSaved: n - m, interestSaved: Math.max(0, Math.round(baseInterest - interest)), newTenureMonths: m }
}

export function rateShock(plan: FundingPlan, deltaPct: number): { ratePct: number; emi: number; emiIncrease: number } {
  const ratePct = plan.ratePct + deltaPct
  const emi = calculateEMI(plan.eligibleLoan, ratePct, plan.tenureMonths)
  return { ratePct, emi, emiIncrease: emi - plan.emi }
}

// ---------------------------------------------------------------- construction carry

function parseDate(s?: string | null): Date | null {
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

export function monthsBetween(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
}

export interface ConstructionCarry {
  monthsToPossession: number
  possessionSource: 'rera' | 'builder'
  preEmiNow: number
  preEmiAtPossession: number
  totalPreEmi: number
  totalRent: number
  totalCarry: number
  delayStress: { months: number; extraCost: number }[]
}

/**
 * Pre-EMI is interest-only on the disbursed part of the loan. Banks disburse by construction
 * stage, so the disbursed share is approximated by constructionPercent rising linearly to 100%.
 */
export function constructionCarry(
  project: Project, loan: number, ratePct: number, profile: FinanceProfile,
  now: Date = new Date(), a: FinanceAssumptions = FINANCE_DEFAULTS,
): ConstructionCarry | null {
  if (project.constructionStatus === 'ready_to_move' || !(loan > 0)) return null
  const rera = parseDate(project.reraPossessionDate)
  const builder = parseDate(project.possessionDate)
  const target = rera ?? builder
  if (!target) return null
  const months = Math.max(0, monthsBetween(now, target))
  const start = Math.min(100, Math.max(0, project.constructionPercent ?? 0)) / 100
  const r = monthlyRate(ratePct)
  const rent = Math.max(0, profile.monthlyRent ?? 0)
  const totalPreEmi = Math.round(months * loan * ((start + 1) / 2) * r)
  const totalRent = Math.round(months * rent)
  return {
    monthsToPossession: months,
    possessionSource: rera ? 'rera' : 'builder',
    preEmiNow: Math.round(loan * start * r),
    preEmiAtPossession: Math.round(loan * r),
    totalPreEmi, totalRent, totalCarry: totalPreEmi + totalRent,
    delayStress: a.delayStressMonths.map((d) => ({ months: d, extraCost: Math.round(d * (loan * r + rent)) })),
  }
}

// ---------------------------------------------------------------- RERA and legal risk

export type RiskSeverity = 'block' | 'warn' | 'info'
export interface RiskFlag { code: string; severity: RiskSeverity; message: string }
export type RiskLevel = 'blocked' | 'caution' | 'clear' | 'unknown'

/** Every field read here is optional, so this works before RERA data exists. */
export function deriveRiskFlags(project: Project, now: Date = new Date()): { level: RiskLevel; flags: RiskFlag[] } {
  const flags: RiskFlag[] = []
  const push = (code: string, severity: RiskSeverity, message: string) => flags.push({ code, severity, message })
  const underConstruction = project.constructionStatus === 'under_construction' || project.constructionStatus === 'new_launch'

  if (project.reraStatus == null) push('rera_unknown', 'info', 'RERA details are not available for this project yet.')
  else if (project.reraStatus === 'not_registered') push('rera_not_registered', 'block', 'This project is not registered with RERA. Most banks will not fund it.')
  else if (project.reraStatus === 'expired') push('rera_expired', 'block', 'The RERA registration has expired. Most banks will not fund it until it is renewed.')
  else if (project.reraStatus === 'pending') push('rera_pending', 'warn', 'RERA registration is pending. Banks may delay or refuse funding.')

  const reraExpiry = parseDate(project.reraExpiry)
  const reraPossession = parseDate(project.reraPossessionDate)
  const builderPossession = parseDate(project.possessionDate)
  const possession = reraPossession ?? builderPossession
  if (reraExpiry && possession && reraExpiry < possession)
    push('rera_expires_before_possession', 'warn', 'The RERA registration expires before possession. Check whether an extension is filed.')
  if (reraPossession && builderPossession && monthsBetween(reraPossession, builderPossession) > 0)
    push('possession_after_rera', 'warn', `The builder's target possession is ${monthsBetween(reraPossession, builderPossession)} month(s) after the RERA possession date.`)

  if (project.litigation) push('litigation', 'warn', 'There is litigation on this project. Banks may decline or ask for a legal opinion.')
  if (underConstruction && project.commencementCertificate === false) push('no_cc', 'warn', 'Commencement certificate is not confirmed.')
  if (project.constructionStatus === 'ready_to_move' && project.occupancyCertificate !== true) push('no_oc', 'warn', 'Occupancy certificate is not confirmed. Banks usually need it for ready homes.')
  if (project.constructionStatus !== 'ready_to_move' && (project.bankApprovals ?? []).length === 0)
    push('no_bank_approvals', 'info', 'No bank approvals are listed for this project. Approval is checked per bank.')
  if (project.constructionStatus === 'under_construction' && possession && project.constructionPercent != null) {
    const left = monthsBetween(now, possession)
    if (left >= 0 && left <= 12 && project.constructionPercent < 60)
      push('delay_risk', 'warn', 'Possession is within 12 months but construction is under 60% complete. Delay is likely.')
  }

  const level: RiskLevel = flags.some((f) => f.severity === 'block') ? 'blocked'
    : flags.some((f) => f.severity === 'warn') ? 'caution'
    : project.reraStatus == null ? 'unknown' : 'clear'
  return { level, flags }
}
