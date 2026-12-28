import type { Project, UnitConfig } from '@/types/project'
import type { UserIntent } from '@/types/user'
import { formatINR } from '@/lib/finance-calculations'
import { formatPossession } from '@/lib/match-score'
import { bhkMatchLevel } from '@/lib/matched-units'
import { displayCity, sameCity } from '@/lib/cities'
import { planFunding } from '@/lib/finance-engine'
import { isFinanceReady, type StoredFinance } from '@/lib/finance-profile'
import { selectTargetUnit } from '@/lib/property-score'

export type FitCheckStatus = 'fits' | 'does_not_fit' | 'unknown'

export type FitCheckKey = 'budget' | 'affordability' | 'location' | 'bhk' | 'timeline' | 'rera'

export interface FitCheckItem {
  key: FitCheckKey
  label: string
  text: string
  status: FitCheckStatus
}

export interface FitWarning {
  code: 'litigation' | 'rera_expired' | 'rera_not_registered'
  label: string
  detail: string
  severity: 'critical' | 'warning'
}

export interface ProjectFitSummary {
  hasBrief: boolean
  hasFinance: boolean
  differentCity: boolean
  /** All applicable checks for the detail / popover view. */
  checks: FitCheckItem[]
  /** Up to 4 concise checks for project cards. Empty when neither brief nor finance is set. */
  cardChecks: FitCheckItem[]
  /** Litigation and RERA risk warnings (always populated, even without a brief). */
  warnings: FitWarning[]
}

const TIMELINE_MAX_YEARS: Record<string, number> = {
  under_1_year: 1,
  '1_to_2_years': 2,
  '3_to_5_years': 5,
  '5_plus': 10,
}

export function hasBuyerBrief(intent: UserIntent | null | undefined): boolean {
  if (!intent) return false
  const hasBudget =
    (intent.budget?.min ?? 0) > 0 ||
    (intent.budget?.max ?? 0) > 0 ||
    Boolean(intent.budget?.isOpenMax)
  return Boolean(
    hasBudget ||
      (intent.subLocations && intent.subLocations.length > 0) ||
      (intent.bhkType && intent.bhkType.length > 0) ||
      Boolean(intent.timeline) ||
      Boolean(intent.city && intent.city.trim().length > 0),
  )
}

function buildWarnings(project: Project): FitWarning[] {
  const warnings: FitWarning[] = []
  if (project.reraStatus === 'not_registered') {
    warnings.push({
      code: 'rera_not_registered',
      label: 'MahaRERA not registered',
      detail: 'No MahaRERA registration recorded. Verify legal standing before paying any advance.',
      severity: 'critical',
    })
  } else if (project.reraStatus === 'expired') {
    warnings.push({
      code: 'rera_expired',
      label: 'MahaRERA expired',
      detail: 'MahaRERA registration has expired. Verify extension status directly on the MahaRERA portal.',
      severity: 'critical',
    })
  }
  if (project.litigation) {
    warnings.push({
      code: 'litigation',
      label: 'Litigation noted',
      detail: 'A legal dispute is noted in this project record. Review details before booking.',
      severity: 'warning',
    })
  }
  return warnings
}

function checkBudget(project: Project, intent: UserIntent): FitCheckItem | null {
  const uMin = intent.budget?.min || 0
  const isOpenMax = Boolean(intent.budget?.isOpenMax)
  const uMax = isOpenMax ? Infinity : intent.budget?.max || 0
  if (!isOpenMax && uMin <= 0 && uMax <= 0) return null

  const prices = (project.unitConfigs || [])
    .map((u) => u.price)
    .filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0)

  if (prices.length === 0) {
    return {
      key: 'budget',
      label: 'Budget',
      text: 'Price not listed',
      status: 'unknown',
    }
  }

  const pMin = Math.min(...prices)
  if (isOpenMax || uMax <= 0) {
    return {
      key: 'budget',
      label: 'Budget',
      text: pMin >= uMin ? 'Within your budget' : `Starts at ${formatINR(pMin)}`,
      status: 'fits',
    }
  }

  if (pMin <= uMax) {
    return {
      key: 'budget',
      label: 'Budget',
      text: 'Within your budget',
      status: 'fits',
    }
  }

  const overBy = Math.round(pMin - uMax)
  return {
    key: 'budget',
    label: 'Budget',
    text: `Above your budget by ${formatINR(overBy)}`,
    status: 'does_not_fit',
  }
}

function checkLocation(project: Project, intent: UserIntent): { item: FitCheckItem | null; differentCity: boolean } {
  const hasCity = Boolean(intent.city && intent.city.trim().length > 0)
  const differentCity = hasCity && Boolean(project.city) && !sameCity(project.city, intent.city)

  if (differentCity) {
    return {
      differentCity: true,
      item: {
        key: 'location',
        label: 'Area',
        text: `In ${displayCity(project.city)}, outside ${displayCity(intent.city)}`,
        status: 'does_not_fit',
      },
    }
  }

  const subLocations = (intent.subLocations || []).map((s) => s.trim()).filter(Boolean)
  if (subLocations.length === 0) {
    return { differentCity: false, item: null }
  }

  const pLoc = (project.location || '').trim()
  if (!pLoc) {
    return {
      differentCity: false,
      item: {
        key: 'location',
        label: 'Area',
        text: 'Locality not listed',
        status: 'unknown',
      },
    }
  }

  const pLower = pLoc.toLowerCase()
  const exact = subLocations.find((sl) => {
    const slLower = sl.toLowerCase()
    return pLower.includes(slLower) || slLower.includes(pLower)
  })
  if (exact) {
    return {
      differentCity: false,
      item: {
        key: 'location',
        label: 'Area',
        text: 'In your preferred area',
        status: 'fits',
      },
    }
  }

  const pWords = new Set(pLower.split(/[\s,\-/]+/).filter((w) => w.length >= 4))
  const nearby = subLocations.some((sl) =>
    sl
      .toLowerCase()
      .split(/[\s,\-/]+/)
      .some((w) => w.length >= 4 && pWords.has(w)),
  )
  if (nearby) {
    return {
      differentCity: false,
      item: {
        key: 'location',
        label: 'Area',
        text: `Near your preferred area (${pLoc})`,
        status: 'fits',
      },
    }
  }

  return {
    differentCity: false,
    item: {
      key: 'location',
      label: 'Area',
      text: `Outside preferred areas (${pLoc})`,
      status: 'does_not_fit',
    },
  }
}

function checkBhk(project: Project, intent: UserIntent): FitCheckItem | null {
  const wanted = (intent.bhkType || []).map((b) => b.trim()).filter(Boolean)
  if (wanted.length === 0) return null

  const types = (project.unitConfigs || []).map((u) => (u.type || '').trim()).filter(Boolean)
  if (types.length === 0) {
    return {
      key: 'bhk',
      label: 'Configuration',
      text: 'Unit configurations not listed',
      status: 'unknown',
    }
  }

  const { level, matched } = bhkMatchLevel(types, wanted)
  if (level === 'exact' && matched) {
    const clean = matched.replace(/(\d+(?:\.\d+)?)\s*BHK/i, '$1 BHK')
    return {
      key: 'bhk',
      label: 'Configuration',
      text: `${clean} available`,
      status: 'fits',
    }
  }

  const wantedLabel = wanted
    .slice(0, 2)
    .map((w) => w.replace(/(\d+(?:\.\d+)?)\s*BHK/i, '$1 BHK'))
    .join(' / ')
  return {
    key: 'bhk',
    label: 'Configuration',
    text: `${wantedLabel} not listed`,
    status: 'does_not_fit',
  }
}

function checkTimeline(project: Project, intent: UserIntent, now: Date): FitCheckItem | null {
  const targetKey = intent.timeline?.trim()
  if (!targetKey) return null
  const maxYears = TIMELINE_MAX_YEARS[targetKey]
  if (maxYears == null) return null

  if (project.constructionStatus === 'ready_to_move') {
    return {
      key: 'timeline',
      label: 'Possession',
      text: 'Ready to move',
      status: 'fits',
    }
  }

  if (!project.possessionDate) {
    return {
      key: 'timeline',
      label: 'Possession',
      text: 'Possession date not listed',
      status: 'unknown',
    }
  }

  const parsed = new Date(project.possessionDate)
  if (Number.isNaN(parsed.getTime())) {
    return {
      key: 'timeline',
      label: 'Possession',
      text: 'Possession date not listed',
      status: 'unknown',
    }
  }

  const yearsOut = (parsed.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 365.25)
  const formatted = formatPossession(project)
  if (yearsOut <= maxYears) {
    return {
      key: 'timeline',
      label: 'Possession',
      text: `Possession by your target date (${formatted})`,
      status: 'fits',
    }
  }

  return {
    key: 'timeline',
    label: 'Possession',
    text: `Possession after target date (${formatted})`,
    status: 'does_not_fit',
  }
}

function checkRera(project: Project): FitCheckItem {
  switch (project.reraStatus) {
    case 'registered':
      return {
        key: 'rera',
        label: 'MahaRERA',
        text: 'MahaRERA registered',
        status: 'fits',
      }
    case 'pending':
      return {
        key: 'rera',
        label: 'MahaRERA',
        text: 'MahaRERA pending',
        status: 'unknown',
      }
    case 'expired':
      return {
        key: 'rera',
        label: 'MahaRERA',
        text: 'MahaRERA expired',
        status: 'does_not_fit',
      }
    case 'not_registered':
      return {
        key: 'rera',
        label: 'MahaRERA',
        text: 'MahaRERA not registered',
        status: 'does_not_fit',
      }
    default:
      return {
        key: 'rera',
        label: 'MahaRERA',
        text: 'MahaRERA status not provided',
        status: 'unknown',
      }
  }
}

function checkAffordability(
  project: Project,
  intent: UserIntent | null | undefined,
  finance: StoredFinance | null | undefined,
  explicitUnit?: UnitConfig | null,
): FitCheckItem | null {
  if (!finance || !isFinanceReady(finance)) return null
  const unit = selectTargetUnit(project, intent, explicitUnit)
  if (!unit) {
    return {
      key: 'affordability',
      label: 'Affordability',
      text: 'Price not listed to check affordability',
      status: 'unknown',
    }
  }

  const plan = planFunding(project, unit, finance, {
    ratePct: finance.ratePct,
    tenureYears: finance.tenureYears,
  })

  if (plan.verdict === 'not_eligible') {
    return {
      key: 'affordability',
      label: 'Affordability',
      text: 'Loan unlikely with current finance details',
      status: 'does_not_fit',
    }
  }

  if (plan.verdict === 'short' && finance.savings <= 0) {
    return {
      key: 'affordability',
      label: 'Affordability',
      text: `Loan eligible (${formatINR(plan.emi)}/mo EMI); add savings to check upfront cash`,
      status: 'unknown',
    }
  }

  if (plan.verdict === 'short') {
    return {
      key: 'affordability',
      label: 'Affordability',
      text: `Short by ${formatINR(Math.abs(plan.surplus))} on upfront cash`,
      status: 'does_not_fit',
    }
  }

  if (plan.verdict === 'tight') {
    return {
      key: 'affordability',
      label: 'Affordability',
      text: `Tight fit (${formatINR(plan.emi)}/mo EMI)`,
      status: 'fits',
    }
  }

  return {
    key: 'affordability',
    label: 'Affordability',
    text: `Fits finances (${formatINR(plan.emi)}/mo EMI)`,
    status: 'fits',
  }
}

export function evaluateProjectFit(
  project: Project,
  intent: UserIntent | null | undefined,
  options?: { now?: Date; maxCardChecks?: number; finance?: StoredFinance | null; unit?: UnitConfig | null },
): ProjectFitSummary {
  const now = options?.now ?? new Date()
  const maxCardChecks = options?.maxCardChecks ?? 4
  const warnings = buildWarnings(project)
  const briefPresent = hasBuyerBrief(intent)
  const financePresent = Boolean(options?.finance && isFinanceReady(options.finance))
  const affordabilityItem = checkAffordability(project, intent, options?.finance, options?.unit)

  if (!briefPresent || !intent) {
    const checks = [affordabilityItem, checkRera(project)].filter(
      (item): item is FitCheckItem => item !== null,
    )
    return {
      hasBrief: false,
      hasFinance: financePresent,
      differentCity: false,
      checks,
      cardChecks: financePresent ? checks.slice(0, maxCardChecks) : [],
      warnings,
    }
  }

  const budgetItem = checkBudget(project, intent)
  const { item: locationItem, differentCity } = checkLocation(project, intent)
  const bhkItem = checkBhk(project, intent)
  const timelineItem = checkTimeline(project, intent, now)
  const reraItem = checkRera(project)

  const checks: FitCheckItem[] = [
    budgetItem,
    affordabilityItem,
    locationItem,
    bhkItem,
    timelineItem,
    reraItem,
  ].filter((item): item is FitCheckItem => item !== null)

  return {
    hasBrief: true,
    hasFinance: financePresent,
    differentCity,
    checks,
    cardChecks: checks.slice(0, maxCardChecks),
    warnings,
  }
}
