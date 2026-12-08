import { z } from 'zod'
import { calculateEMI } from '@/lib/finance-calculations'
import { affordability, COST_DEFAULTS, ltvForPrice } from '@/lib/cost-of-ownership'
import type { UserIntent } from '@/types/user'

export const GOALS = ['live_in', 'invest'] as const
export type BuyerGoal = (typeof GOALS)[number]

export const PROPERTY_TYPES = ['flat', 'house', 'land'] as const
export type BuyerPropertyType = (typeof PROPERTY_TYPES)[number]

export const PAYMENT_MODES = ['loan', 'cash'] as const
export type BuyerPaymentMode = (typeof PAYMENT_MODES)[number]

export type ReadinessBand = 'green' | 'amber' | 'red'

export const buyerProfileSchema = z.object({
  goal: z.enum(GOALS).default('live_in'),
  property_type: z.enum(PROPERTY_TYPES).default('flat'),
  city: z.string().trim().min(2).max(60).default('Pune'),
  payment_mode: z.enum(PAYMENT_MODES).default('loan'),
  budget_min: z.number().nonnegative().max(1_000_000_000).default(0),
  budget_max: z.number().positive().max(1_000_000_000).default(12_500_000),
  monthly_income: z.number().nonnegative().max(100_000_000).nullable().optional(),
  existing_emis: z.number().nonnegative().max(50_000_000).default(0),
  down_payment: z.number().nonnegative().max(1_000_000_000).nullable().optional(),
  family_needs: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  work_location: z.string().trim().max(120).nullable().optional(),
  family_location: z.string().trim().max(120).nullable().optional(),
  preferred_localities: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  current_step: z.number().int().min(1).max(9).default(1),
  completed: z.boolean().optional(),
})

export type BuyerProfileInput = z.infer<typeof buyerProfileSchema>

export interface BudgetOutlayBreakdown {
  basePropertyPrice: number
  stampDuty: number
  registration: number
  gstAndLegal: number
  totalAllIn: number
}

export interface BudgetReadinessResult {
  paymentMode: BuyerPaymentMode
  realisticBudget: number
  loanAmount: number
  estimatedEmi: number
  ratePct: number
  tenureYears: number
  foirRatio: number | null
  readiness: ReadinessBand
  readinessLabel: string
  tips: string[]
  outlay: BudgetOutlayBreakdown
  disclaimer: string
}

const DEFAULT_RATE_PCT = 8.75
const DEFAULT_TENURE_YEARS = 20

export function getStepsForPaymentMode(paymentMode: BuyerPaymentMode): string[] {
  const base = ['goal', 'property_type', 'city', 'payment_mode', 'budget']
  if (paymentMode === 'loan') {
    base.push('income_emi')
  }
  base.push('family_needs', 'locations')
  return base
}

/**
 * Pure financial readiness evaluator for both loan buyers and cash buyers.
 * Estimates only — never legal or tax advice. Commission is never an input.
 */
export function evaluateBudgetReadiness(
  profile: Pick<
    BuyerProfileInput,
    'payment_mode' | 'property_type' | 'budget_max' | 'monthly_income' | 'existing_emis' | 'down_payment'
  >,
  opts: { ratePct?: number; tenureYears?: number } = {},
): BudgetReadinessResult {
  const ratePct = opts.ratePct ?? DEFAULT_RATE_PCT
  const tenureYears = opts.tenureYears ?? DEFAULT_TENURE_YEARS
  const statedBudget = Math.max(1_000_000, Math.round(profile.budget_max))

  // Reverse-estimate base agreement price from all-in budget (approx. 12% statutory + legal overhead for flats)
  const overheadMultiplier = profile.property_type === 'land' ? 1.08 : 1.12
  const basePropertyPrice = Math.round(statedBudget / overheadMultiplier)
  const stampDuty = Math.round((basePropertyPrice * COST_DEFAULTS.stampDutyPct) / 100)
  const registration = Math.min(
    Math.round((basePropertyPrice * COST_DEFAULTS.registrationPct) / 100),
    COST_DEFAULTS.registrationCap,
  )
  const gstPct = profile.property_type === 'land' ? 0 : COST_DEFAULTS.gstStandardPct
  const gstAndLegal = Math.round(
    (basePropertyPrice * (gstPct + COST_DEFAULTS.legalAndOtherPct)) / 100,
  )
  const totalAllIn = basePropertyPrice + stampDuty + registration + gstAndLegal

  if (profile.payment_mode === 'cash') {
    const liquidCash = profile.down_payment ?? statedBudget
    const reserveRatio = liquidCash / Math.max(1, totalAllIn)
    const readiness: ReadinessBand =
      reserveRatio >= 1.05 ? 'green' : reserveRatio >= 0.92 ? 'amber' : 'red'
    const readinessLabel =
      readiness === 'green'
        ? 'Ready to shortlist'
        : readiness === 'amber'
          ? 'Tight buffer — keep statutory reserve'
          : 'All-in cost exceeds available cash'

    return {
      paymentMode: 'cash',
      realisticBudget: Math.min(totalAllIn, Math.round(liquidCash)),
      loanAmount: 0,
      estimatedEmi: 0,
      ratePct,
      tenureYears,
      foirRatio: null,
      readiness,
      readinessLabel,
      tips: [
        'Keep 7% to 8% liquid for Maharashtra stamp duty and registration ahead of signing.',
        'Because no bank legal team reviews a cash purchase, always wait for our licensed advocate verification before paying a token.',
        'Tie milestone payments to RERA escrow progress rather than fixed calendar dates.',
      ],
      outlay: { basePropertyPrice, stampDuty, registration, gstAndLegal, totalAllIn },
      disclaimer: 'This is an estimate based on your inputs, not financial, legal, or tax advice.',
    }
  }

  // Loan buyer calculation
  const ltv = ltvForPrice(basePropertyPrice)
  const targetLoan = Math.round(basePropertyPrice * ltv)
  const estimatedEmi = calculateEMI(targetLoan, ratePct, tenureYears * 12)
  const ownNeeded = Math.max(0, totalAllIn - targetLoan)
  const ownAvailable = profile.down_payment ?? ownNeeded
  const income = profile.monthly_income ?? 0
  const existingEmis = profile.existing_emis ?? 0

  const foir = income > 0 ? affordability(income, existingEmis, estimatedEmi) : null
  const hasDownPaymentBuffer = ownAvailable >= ownNeeded * 0.95

  let readiness: ReadinessBand = 'amber'
  if (foir) {
    if (foir.status === 'comfortable' && hasDownPaymentBuffer) {
      readiness = 'green'
    } else if (foir.status === 'risky' || ownAvailable < ownNeeded * 0.7) {
      readiness = 'red'
    } else {
      readiness = 'amber'
    }
  } else if (!hasDownPaymentBuffer) {
    readiness = 'amber'
  }

  // If income is known and FOIR exceeds max, compute realistic ceiling at comfortable 30% FOIR
  let realisticBudget = totalAllIn
  if (income > 0 && foir && foir.status !== 'comfortable') {
    const safeEmi = Math.max(0, income * COST_DEFAULTS.foirComfortable - existingEmis)
    const r = ratePct / 12 / 100
    const n = tenureYears * 12
    const safeLoan =
      r > 0 && n > 0
        ? Math.round(safeEmi * ((Math.pow(1 + r, n) - 1) / (r * Math.pow(1 + r, n))))
        : 0
    realisticBudget = Math.max(1_000_000, safeLoan + ownAvailable)
  }

  const readinessLabel =
    readiness === 'green'
      ? 'Ready to shortlist'
      : readiness === 'amber'
        ? 'Stretch budget — plan buffer'
        : 'EMI or cash buffer is strained'

  return {
    paymentMode: 'loan',
    realisticBudget,
    loanAmount: targetLoan,
    estimatedEmi,
    ratePct,
    tenureYears,
    foirRatio: foir ? Math.round(foir.ratio * 1000) / 1000 : null,
    readiness,
    readinessLabel,
    tips: [
      'Hold at least 20% down payment plus 7% stamp duty and registration in liquid funds.',
      'Aim to keep total household EMIs under 30% to 35% of net monthly income to absorb rate hikes.',
      'Secure an in-principle home loan sanction before negotiating final pricing with a builder.',
    ],
    outlay: { basePropertyPrice, stampDuty, registration, gstAndLegal, totalAllIn },
    disclaimer: 'This is an estimate based on your inputs, not financial, legal, or tax advice.',
  }
}

/**
 * Bridges a consulting Decision Profile to the existing UserIntent shape so
 * legacy matching, shortlist scoring, and cloud sync stay seamlessly compatible.
 */
export function profileToUserIntent(profile: BuyerProfileInput): UserIntent {
  const mappedType =
    profile.property_type === 'flat'
      ? 'Apartment'
      : profile.property_type === 'house'
        ? 'Villa'
        : 'Plot'
  const subLocations = [
    ...profile.preferred_localities,
    ...(profile.work_location ? [profile.work_location] : []),
  ].filter(Boolean)

  return {
    name: '',
    phone: '',
    email: '',
    city: profile.city || 'Pune',
    subLocations: Array.from(new Set(subLocations)),
    workLocation: profile.work_location ?? '',
    purpose: profile.goal === 'invest' ? 'investment' : 'self-use',
    propertyType: [mappedType],
    bhkType: profile.property_type === 'flat' ? ['2BHK', '3BHK'] : [],
    budget: {
      min: profile.budget_min,
      max: profile.budget_max,
      isOpenMax: false,
    },
    timeline: '1_to_2_years',
    preferences: profile.family_needs,
    location: profile.city || 'Pune',
    rejectedProjects: [],
    savedProjects: [],
  }
}
