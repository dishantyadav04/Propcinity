import type { Project, UnitConfig } from '@/types/project'
import { calculateEMI } from './finance-calculations'

/**
 * Defaults for Maharashtra / Pune.
 * VERIFY every rate below against current Maharashtra IGR / GST rules before launch; they change.
 * This is an estimate, not tax or legal advice. Later: move to admin settings or env.
 */
export const COST_DEFAULTS = {
  stampDutyPct: 7,              // VERIFY: stamp duty + metro cess + local body tax combined
  registrationPct: 1,
  registrationCap: 30_000,      // VERIFY
  gstStandardPct: 5,            // under-construction, non-affordable, no input credit
  gstAffordablePct: 1,
  affordablePriceCap: 4_500_000,
  affordableCarpetCapSqft: 645, // about 60 sq m; VERIFY the city's metro classification
  legalAndOtherPct: 0.5,
  maintenanceFallbackPerSqft: 3, // INR/sq ft/month when the project has no data (estimate)
  maintenanceMonthsUpfront: 12,
  foirComfortable: 0.30,        // total EMIs / income considered comfortable
  foirMax: 0.45,                // above this banks often decline or cut the loan
}
export type CostAssumptions = typeof COST_DEFAULTS

/** RBI loan-to-value norms for home loans. */
export function ltvForPrice(price: number): number {
  if (price <= 3_000_000) return 0.9
  if (price <= 7_500_000) return 0.8
  return 0.75
}

export function gstPercent(
  project: Pick<Project, 'constructionStatus' | 'occupancyCertificate'>,
  price: number, carpetSqft: number, a: CostAssumptions = COST_DEFAULTS
): number {
  if (project.constructionStatus === 'ready_to_move' && project.occupancyCertificate) return 0
  const affordable = price <= a.affordablePriceCap && carpetSqft > 0 && carpetSqft <= a.affordableCarpetCapSqft
  return affordable ? a.gstAffordablePct : a.gstStandardPct
}

export interface CostBreakdown {
  price: number
  parking: number
  gst: number
  gstPct: number
  stampDuty: number
  registration: number
  legalAndOther: number
  maintenanceUpfront: number
  maintenanceIsEstimate: boolean
  allIn: number            // total cash value of the purchase
  ltv: number
  loan: number
  ownContribution: number  // allIn minus loan: what you pay from your own pocket over the build
  monthlyEmi: number
}

export function computeCost(
  project: Project,
  unit: UnitConfig,
  opts: { ratePct: number; tenureYears: number },
  a: CostAssumptions = COST_DEFAULTS
): CostBreakdown {
  const price = unit.price
  // DECISION (ask me): is the quoted unit price inclusive of parking? If yes, leave projects.parking_charge empty.
  const parking = (project.parkingCharge ?? 0) * (unit.parking ?? 0)
  const agreementValue = price + parking
  const gstPct = gstPercent(project, price, unit.area, a)
  const gst = Math.round((agreementValue * gstPct) / 100)
  const stampDuty = Math.round((agreementValue * a.stampDutyPct) / 100)
  const registration = Math.min(Math.round((agreementValue * a.registrationPct) / 100), a.registrationCap)
  const legalAndOther = Math.round((price * a.legalAndOtherPct) / 100)
  const perSqft = project.maintenancePerSqft ?? a.maintenanceFallbackPerSqft
  const maintenanceUpfront = Math.round(unit.area * perSqft * a.maintenanceMonthsUpfront)
  const allIn = agreementValue + gst + stampDuty + registration + legalAndOther + maintenanceUpfront
  const ltv = ltvForPrice(price)
  const loan = Math.round(price * ltv)
  return {
    price, parking, gst, gstPct, stampDuty, registration, legalAndOther, maintenanceUpfront,
    maintenanceIsEstimate: project.maintenancePerSqft == null,
    allIn, ltv, loan,
    ownContribution: allIn - loan,
    // calculateEMI takes months, so convert from the UI's years.
    monthlyEmi: calculateEMI(loan, opts.ratePct, opts.tenureYears * 12),
  }
}

export type AffordabilityStatus = 'comfortable' | 'stretch' | 'risky'

export function affordability(
  monthlyIncome: number, existingEmis: number, newEmi: number, a: CostAssumptions = COST_DEFAULTS
): { ratio: number; status: AffordabilityStatus; incomeForComfort: number } | null {
  if (!(monthlyIncome > 0)) return null
  const total = Math.max(0, existingEmis) + newEmi
  const ratio = total / monthlyIncome
  const status: AffordabilityStatus =
    ratio <= a.foirComfortable ? 'comfortable' : ratio <= a.foirMax ? 'stretch' : 'risky'
  return { ratio, status, incomeForComfort: Math.ceil(total / a.foirComfortable) }
}
