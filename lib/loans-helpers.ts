import { balanceAfter, emiExact, type BankProduct } from '@/lib/finance-engine'
import { rateAgeDays } from '@/lib/loan-product-schema'
import type { Blog } from '@/types/blog'

export const LOAN_RATE_STALE_DAYS = 45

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
