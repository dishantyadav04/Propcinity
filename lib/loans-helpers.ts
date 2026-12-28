import {
  balanceAfter,
  emiExact,
  FINANCE_DEFAULTS,
  incomeBasedLoan,
  maxAffordablePrice,
  maxTenureMonths,
  processingFee,
  rateForProfile,
  type BankProduct,
  type FinanceProfile,
} from '@/lib/finance-engine'
import { calculateEMI } from '@/lib/finance-calculations'
import { ltvForPrice } from '@/lib/cost-of-ownership'
import { isFinanceReady, type StoredFinance } from '@/lib/finance-profile'
import { rateAgeDays } from '@/lib/loan-product-schema'
import type { Blog } from '@/types/blog'

export const LOAN_RATE_STALE_DAYS = 45

export type BankCategory = 'psu' | 'private' | 'hfc'

const PSU_KEYWORDS = [
  'sbi',
  'state bank',
  'bank of baroda',
  'bob',
  'punjab national',
  'pnb bank',
  'canara',
  'union bank',
  'bank of india',
  'indian bank',
  'central bank',
  'bank of maharashtra',
  'uco',
  'idbi',
]

const HFC_KEYWORDS = [
  'housing',
  'hfc',
  'lic',
  'bajaj',
  'tata capital',
  'godrej',
  'aditya birla',
  'piramal',
  'aadhar',
  'homefirst',
  'home first',
  'l&t',
  'l & t',
  'pnb housing',
  'icici home',
  'aavas',
  'aptus',
  'shriram',
  'indiabulls',
  'sammaan',
]

/**
 * Computes a sensible default loan amount for loan calculators:
 * 1. When opened from a project page (`projectPrice > 0`), uses the RBI LTV loan for that price.
 * 2. Otherwise, when the buyer's finance profile is ready, uses their estimated eligible loan
 *    rounded to the nearest lakh.
 * 3. Falls back to Rs 50L when neither is known.
 */
export function deriveDefaultLoanAmount(
  finance: StoredFinance,
  ready: boolean,
  projectPrice?: number | null,
): number {
  if (typeof projectPrice === 'number' && Number.isFinite(projectPrice) && projectPrice > 0) {
    return Math.max(500_000, Math.round((projectPrice * ltvForPrice(projectPrice)) / 100_000) * 100_000)
  }
  if (ready && isFinanceReady(finance)) {
    const months = Math.min(Math.round(finance.tenureYears * 12), maxTenureMonths(finance))
    if (months > 0) {
      const incomeLoan = incomeBasedLoan(finance, finance.ratePct, months)
      const maxPrice = maxAffordablePrice(finance, {
        ratePct: finance.ratePct,
        tenureYears: finance.tenureYears,
      })
      const ltvLoan = maxPrice > 0 ? Math.round(maxPrice * ltvForPrice(maxPrice)) : incomeLoan
      const eligible = Math.max(0, Math.min(incomeLoan, ltvLoan))
      if (eligible >= 500_000) {
        return Math.round(eligible / 100_000) * 100_000
      }
    }
  }
  return 5_000_000
}

/** Classifies an Indian home-loan lender into PSU bank, Private bank, or HFC. */
export function classifyBankCategory(bankName: string): BankCategory {
  const name = bankName.trim().toLowerCase()
  if (HFC_KEYWORDS.some((kw) => name.includes(kw))) return 'hfc'
  if (PSU_KEYWORDS.some((kw) => name.includes(kw))) return 'psu'
  return 'private'
}

export interface BalanceTransferQuote {
  productId: string
  bankName: string
  bankLogoUrl?: string
  category: BankCategory
  newRatePct: number
  rateDropPct: number
  currentEmi: number
  newEmi: number
  monthlySaving: number
  processingFee: number
  modtAndLegalEst: number
  switchingCost: number
  grossInterestSaved: number
  netSavings: number
  breakEvenMonths: number | null
  withinIncome: boolean
  rateAsOf: string
  sourceUrl?: string
}

/**
 * Evaluates switching an existing home loan (plus optional top-up) to each eligible lender.
 * Accounts for processing fee + estimated Maharashtra MODT & legal charges (0.3%, capped at Rs 35,000).
 */
export function simulateBalanceTransfer(opts: {
  outstandingLoan: number
  currentRatePct: number
  remainingYears: number
  topUpAmount?: number
  womanCoApplicant?: boolean
  profile: FinanceProfile
  products: BankProduct[]
}): {
  currentEmi: number
  currentRemainingInterest: number
  quotes: BalanceTransferQuote[]
} {
  const loan = Math.max(0, opts.outstandingLoan)
  const topUp = Math.max(0, opts.topUpAmount ?? 0)
  const months = Math.max(0, Math.round(opts.remainingYears * 12))
  if (!(loan > 0) || months <= 0) {
    return { currentEmi: 0, currentRemainingInterest: 0, quotes: [] }
  }

  const currentExactEmi = emiExact(loan, opts.currentRatePct, months)
  const currentEmi = Math.round(currentExactEmi)
  const currentRemainingInterest = Math.max(0, Math.round(currentExactEmi * months - loan))
  const totalNewPrincipal = loan + topUp
  const profileMonths = maxTenureMonths(opts.profile)

  const quotes: BalanceTransferQuote[] = []

  for (const product of opts.products) {
    const rawRate = rateForProfile(opts.profile, product)
    if (rawRate == null) continue
    const womanDiscount = opts.womanCoApplicant ? (product.womanConcessionPct ?? 0.05) : 0
    const newRatePct = Math.max(5, Math.round((rawRate - womanDiscount) * 100) / 100)
    const maxAllowedMonths = Math.min(
      months,
      Math.round((product.maxTenureYears ?? FINANCE_DEFAULTS.maxTenureYears) * 12),
      profileMonths > 0 ? profileMonths : months,
    )
    if (maxAllowedMonths <= 0) continue

    // Compare pure transfer savings on the existing principal so top-up doesn't distort savings math
    const transferOnlyEmi = emiExact(loan, newRatePct, maxAllowedMonths)
    const transferOnlyInterest = Math.max(0, Math.round(transferOnlyEmi * maxAllowedMonths - loan))
    const grossInterestSaved = Math.round(currentRemainingInterest - transferOnlyInterest)

    const newExactEmi = emiExact(totalNewPrincipal, newRatePct, maxAllowedMonths)
    const newEmi = Math.round(newExactEmi)
    const monthlySaving = Math.round(currentExactEmi - transferOnlyEmi)

    const fee = processingFee(totalNewPrincipal, product)
    const modtAndLegalEst = Math.min(35_000, Math.max(5_000, Math.round(totalNewPrincipal * 0.003)))
    const switchingCost = fee + modtAndLegalEst
    const netSavings = grossInterestSaved - switchingCost
    const breakEvenMonths = monthlySaving > 0 ? Math.ceil(switchingCost / monthlySaving) : null
    const withinIncome =
      opts.profile.monthlyIncome > 0
        ? totalNewPrincipal <= incomeBasedLoan(opts.profile, newRatePct, maxAllowedMonths)
        : true

    quotes.push({
      productId: product.id,
      bankName: product.bankName,
      bankLogoUrl: product.bankLogoUrl,
      category: classifyBankCategory(product.bankName),
      newRatePct,
      rateDropPct: Math.round((opts.currentRatePct - newRatePct) * 100) / 100,
      currentEmi,
      newEmi,
      monthlySaving,
      processingFee: fee,
      modtAndLegalEst,
      switchingCost,
      grossInterestSaved,
      netSavings,
      breakEvenMonths,
      withinIncome,
      rateAsOf: product.rateAsOf,
      sourceUrl: product.sourceUrl,
    })
  }

  quotes.sort((a, b) => b.netSavings - a.netSavings || a.newRatePct - b.newRatePct)
  return { currentEmi, currentRemainingInterest, quotes }
}

export interface LoanBoosterSuggestion {
  id: 'co_applicant' | 'close_emis' | 'extend_tenure' | 'woman_concession'
  title: string
  impactLabel: string
  detail: string
  extraLoan: number
  interestSaved?: number
}

export interface ConsultantDiagnosis {
  tier: 'strong' | 'moderate' | 'needs_action' | 'incomplete'
  headline: string
  summary: string
  bottleneck: 'none' | 'income' | 'savings' | 'tenure' | 'credit' | 'incomplete'
  eligibleLoan: number
  maxHomeBudget: number
  targetEmi: number
  foirPct: number | null
  maxAllowedYears: number
  boosters: LoanBoosterSuggestion[]
}

/**
 * Produces a loan-officer style diagnosis & actionable what-if boosters for the active profile.
 */
export function computeConsultantDiagnosis(opts: {
  profile: FinanceProfile
  targetLoan: number
  ratePct: number
  tenureYears: number
  readyToMove?: boolean
}): ConsultantDiagnosis {
  const { profile, targetLoan, ratePct, tenureYears, readyToMove = false } = opts
  const totalIncome = Math.max(0, profile.monthlyIncome) + Math.max(0, profile.coApplicantIncome ?? 0)
  const ageValid = profile.age >= FINANCE_DEFAULTS.minAge
  const maxMonths = ageValid ? maxTenureMonths(profile) : 0
  const maxAllowedYears = Math.floor(maxMonths / 12)
  const effectiveMonths = Math.min(Math.round(tenureYears * 12), maxMonths > 0 ? maxMonths : Math.round(tenureYears * 12))
  const targetEmi = calculateEMI(targetLoan, ratePct, effectiveMonths)

  if (totalIncome <= 0 || !ageValid) {
    return {
      tier: 'incomplete',
      headline: 'Enter monthly income and age for your personal loan verdict',
      summary: 'Your numbers stay in your browser with zero CIBIL pull and instantly rank every lender.',
      bottleneck: 'incomplete',
      eligibleLoan: 0,
      maxHomeBudget: 0,
      targetEmi,
      foirPct: null,
      maxAllowedYears: 30,
      boosters: [],
    }
  }

  const eligibleLoan = maxMonths > 0 ? incomeBasedLoan(profile, ratePct, effectiveMonths) : 0
  const maxHomeBudget =
    profile.savings > 0
      ? maxAffordablePrice(profile, { ratePct, tenureYears, readyToMove })
      : Math.round(eligibleLoan / 0.8)
  const foirPct = Math.round(((targetEmi + Math.max(0, profile.existingEmis)) / totalIncome) * 100)
  const foirCapPct = Math.round(FINANCE_DEFAULTS.foirByBand[profile.creditBand] * 100)

  const boosters: LoanBoosterSuggestion[] = []

  // 1. Co-applicant booster (+60k/mo sample)
  const coAppBoosted = incomeBasedLoan(
    { ...profile, coApplicantIncome: (profile.coApplicantIncome ?? 0) + 60_000 },
    ratePct,
    effectiveMonths,
  )
  const coAppDelta = Math.max(0, coAppBoosted - eligibleLoan)
  if (coAppDelta >= 200_000 && !(profile.coApplicantIncome && profile.coApplicantIncome > 0)) {
    boosters.push({
      id: 'co_applicant',
      title: 'Add earning co-applicant (+60k/mo)',
      impactLabel: `+${Math.round(coAppDelta / 100_000)} L loan limit`,
      detail: 'Adding a spouse or parent income lifts FOIR capacity immediately.',
      extraLoan: coAppDelta,
    })
  }

  // 2. Close existing EMIs
  if (profile.existingEmis > 0) {
    const noEmiLoan = incomeBasedLoan({ ...profile, existingEmis: 0 }, ratePct, effectiveMonths)
    const emiDelta = Math.max(0, noEmiLoan - eligibleLoan)
    if (emiDelta >= 100_000) {
      boosters.push({
        id: 'close_emis',
        title: 'Close existing monthly EMIs first',
        impactLabel: `+${Math.round(emiDelta / 100_000)} L loan limit`,
        detail: 'Clearing short-term car or personal EMIs unlocks disproportionate home-loan eligibility.',
        extraLoan: emiDelta,
      })
    }
  }

  // 3. Extend tenure if below age cap
  if (maxAllowedYears > tenureYears) {
    const extLoan = incomeBasedLoan(profile, ratePct, maxMonths)
    const extDelta = Math.max(0, extLoan - eligibleLoan)
    if (extDelta >= 100_000) {
      boosters.push({
        id: 'extend_tenure',
        title: `Extend tenure to ${maxAllowedYears} yrs`,
        impactLabel: `+${Math.round(extDelta / 100_000)} L loan limit`,
        detail: 'Lowers monthly EMI burden now; you can still prepay early with zero RBI penalty on floating loans.',
        extraLoan: extDelta,
      })
    }
  }

  // 4. Woman co-applicant 0.05% concession
  if (targetLoan > 0 && effectiveMonths > 0) {
    const baseTotal = emiExact(targetLoan, ratePct, effectiveMonths) * effectiveMonths
    const discTotal = emiExact(targetLoan, Math.max(5, ratePct - 0.05), effectiveMonths) * effectiveMonths
    const saved = Math.max(0, Math.round(baseTotal - discTotal))
    if (saved >= 10_000) {
      boosters.push({
        id: 'woman_concession',
        title: 'Woman co-applicant (-0.05% rate)',
        impactLabel: `Saves Rs ${Math.round(saved / 1000)}k interest`,
        detail: 'Most PSU and private banks offer a 0.05% rate concession plus lower Maharashtra stamp duty.',
        extraLoan: 0,
        interestSaved: saved,
      })
    }
  }

  if (profile.creditBand === 'poor' || maxMonths <= 0) {
    return {
      tier: 'needs_action',
      headline: maxMonths <= 0 ? 'Age exceeds standard maturity cap' : 'Improve CIBIL score before login',
      summary:
        maxMonths <= 0
          ? 'Standard maturity caps are 60 yrs (salaried) / 65 yrs (self-employed). Adding a younger earning co-applicant helps.'
          : 'Scores below 650 face high decline risk with prime banks. Build 6 months of clean repayments or add a strong co-applicant.',
      bottleneck: maxMonths <= 0 ? 'tenure' : 'credit',
      eligibleLoan,
      maxHomeBudget,
      targetEmi,
      foirPct,
      maxAllowedYears,
      boosters,
    }
  }

  if (targetLoan > eligibleLoan) {
    return {
      tier: 'needs_action',
      headline: 'Target loan is above your current income limit',
      summary: `Your profile supports up to this FOIR cap (${foirCapPct}% of income). Use a booster below or adjust target loan / tenure.`,
      bottleneck: 'income',
      eligibleLoan,
      maxHomeBudget,
      targetEmi,
      foirPct,
      maxAllowedYears,
      boosters,
    }
  }

  if (foirPct > 40 || (profile.savings > 0 && profile.savings < targetLoan * 0.25)) {
    const savingsTight = profile.savings > 0 && profile.savings < targetLoan * 0.25
    return {
      tier: 'moderate',
      headline: savingsTight
        ? 'Loan fits income, but upfront cash is tight'
        : 'Sanctionable, with moderate EMI stretch',
      summary: savingsTight
        ? 'Plan for 20-25% downpayment plus ~7-12% Maharashtra stamp duty, registration, and GST.'
        : `Total EMIs take ${foirPct}% of monthly income. Keep a 6-month EMI reserve for repo rate hikes.`,
      bottleneck: savingsTight ? 'savings' : 'income',
      eligibleLoan,
      maxHomeBudget,
      targetEmi,
      foirPct,
      maxAllowedYears,
      boosters,
    }
  }

  return {
    tier: 'strong',
    headline: 'Strong sanction readiness across prime banks',
    summary: `Total EMIs stay at ${foirPct}% of monthly income (well under the ${foirCapPct}% FOIR ceiling). You have strong rate-negotiation leverage.`,
    bottleneck: 'none',
    eligibleLoan,
    maxHomeBudget,
    targetEmi,
    foirPct,
    maxAllowedYears,
    boosters,
  }
}

/** Maps a maximum affordable property price to /explore's exact budget query bucket. */
export function exploreBudgetHref(maxPrice: number): string {
  if (!(maxPrice > 0)) return '/explore'
  if (maxPrice <= 5_000_000) return '/explore?budget=under-50'
  if (maxPrice <= 10_000_000) return '/explore?budget=50-1cr'
  if (maxPrice <= 20_000_000) return '/explore?budget=1cr-2cr'
  return '/explore?budget=2cr-plus'
}

export interface AmortisationYearRow {
  year: number
  openingBalance: number
  principalPaid: number
  interestPaid: number
  closingBalance: number
}

/**
 * Pure yearly amortisation schedule built directly on emiExact and balanceAfter
 * so UI components never duplicate loan maths.
 */
export function buildAmortisationSchedule(
  principal: number,
  ratePct: number,
  tenureYears: number,
): AmortisationYearRow[] {
  const years = Math.max(0, Math.round(tenureYears))
  const totalMonths = years * 12
  if (!(principal > 0) || totalMonths <= 0) return []

  const monthlyEmi = emiExact(principal, ratePct, totalMonths)
  const rows: AmortisationYearRow[] = []

  for (let year = 1; year <= years; year++) {
    const startMonth = (year - 1) * 12
    const endMonth = year * 12
    const opening = balanceAfter(principal, ratePct, totalMonths, startMonth)
    const closing = balanceAfter(principal, ratePct, totalMonths, endMonth)
    const principalPaid = Math.max(0, opening - closing)
    const totalPaid = monthlyEmi * 12
    const interestPaid = Math.max(0, totalPaid - principalPaid)

    rows.push({
      year,
      openingBalance: Math.round(opening),
      principalPaid: Math.round(principalPaid),
      interestPaid: Math.round(interestPaid),
      closingBalance: Math.max(0, Math.round(closing)),
    })
  }

  return rows
}

export function oldestRateMeta(
  products: Pick<BankProduct, 'rateAsOf'>[],
  now: Date = new Date(),
): { oldestDate: string | null; maxAgeDays: number; isStale: boolean } {
  if (products.length === 0) {
    return { oldestDate: null, maxAgeDays: 0, isStale: false }
  }

  let oldestDate = products[0].rateAsOf
  let maxAgeDays = rateAgeDays(products[0].rateAsOf, now)

  for (let i = 1; i < products.length; i++) {
    const age = rateAgeDays(products[i].rateAsOf, now)
    if (age > maxAgeDays) {
      maxAgeDays = age
      oldestDate = products[i].rateAsOf
    }
  }

  return {
    oldestDate,
    maxAgeDays,
    isStale: maxAgeDays > LOAN_RATE_STALE_DAYS,
  }
}

const LOAN_GUIDE_TAGS = new Set([
  'home-loan',
  'home-loans',
  'loan',
  'loans',
  'finance',
  'emi',
  'mortgage',
  'rera',
])

export function isLoanGuideBlog(blog: Pick<Blog, 'category' | 'tags'>): boolean {
  const cat = (blog.category ?? '').trim().toLowerCase()
  if (cat === 'home loans' || cat === 'home loan' || cat === 'finance' || cat === 'loans') {
    return true
  }
  return (blog.tags ?? []).some((tag) => LOAN_GUIDE_TAGS.has(tag.trim().toLowerCase()))
}
