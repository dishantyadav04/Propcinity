import { z } from 'zod'
import type { BankProduct, CreditBand } from '@/lib/finance-engine'

export const PRODUCT_TYPES = ['home_loan', 'balance_transfer', 'top_up', 'construction', 'lap'] as const

const rate = z.number().min(3).max(25)
const safeHttpUrl = z
  .string()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://')

export const loanProductSchema = z
  .object({
    bank_id: z.string().uuid(),
    product_type: z.enum(PRODUCT_TYPES).default('home_loan'),
    rate_by_band: z
      .object({
        excellent: rate.optional(), good: rate.optional(), fair: rate.optional(),
        poor: rate.optional(), unknown: rate.optional(),
      })
      .refine((v) => Object.values(v).some((x) => typeof x === 'number'), 'Enter at least one rate'),
    self_employed_premium_pct: z.number().min(0).max(3).default(0),
    woman_concession_pct: z.number().min(0).max(2).default(0),
    processing_fee_pct: z.number().min(0).max(3),
    processing_fee_min: z.number().int().nonnegative().nullable().optional(),
    processing_fee_max: z.number().int().nonnegative().nullable().optional(),
    max_ltv_pct: z.number().min(10).max(95).nullable().optional(),
    max_tenure_years: z.number().int().min(1).max(40).nullable().optional(),
    min_income_monthly: z.number().int().nonnegative().nullable().optional(),
    rate_as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
    source_url: safeHttpUrl.nullable().optional(),
    penal_charges: z.string().trim().max(300).nullable().optional(),
    kfs_url: safeHttpUrl.nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
    is_active: z.boolean().default(true),
  })
  .refine(
    (v) => v.processing_fee_min == null || v.processing_fee_max == null || v.processing_fee_min <= v.processing_fee_max,
    { message: 'Minimum fee must not exceed maximum fee', path: ['processing_fee_max'] },
  )

export type LoanProductInput = z.infer<typeof loanProductSchema>

/** Row shape returned by: loan_products select '*, banks(name, aliases)'. Postgres numerics may arrive as strings. */
export interface LoanProductRow {
  id: string
  product_type: string
  rate_by_band: Partial<Record<CreditBand, number>> | null
  self_employed_premium_pct: number | string | null
  woman_concession_pct?: number | string | null
  processing_fee_pct: number | string | null
  processing_fee_min: number | null
  processing_fee_max: number | null
  max_ltv_pct: number | string | null
  max_tenure_years: number | null
  min_income_monthly: number | null
  rate_as_of: string
  source_url: string | null
  penal_charges?: string | null
  kfs_url?: string | null
  banks: { name: string; aliases: string[] | null; logo_url?: string | null } | null
}

const n = (v: number | string | null | undefined): number | undefined => {
  if (v == null || v === '') return undefined
  const x = Number(v)
  return Number.isFinite(x) ? x : undefined
}

export function toBankProduct(row: LoanProductRow): BankProduct | null {
  if (!row.banks?.name) return null
  return {
    id: row.id,
    productType: row.product_type,
    bankName: row.banks.name,
    bankLogoUrl: row.banks.logo_url ?? undefined,
    aliases: row.banks.aliases ?? [],
    rateByBand: row.rate_by_band ?? {},
    selfEmployedPremiumPct: n(row.self_employed_premium_pct) ?? 0,
    womanConcessionPct: n(row.woman_concession_pct) ?? 0,
    processingFeePct: n(row.processing_fee_pct) ?? 0,
    processingFeeMin: row.processing_fee_min ?? undefined,
    processingFeeMax: row.processing_fee_max ?? undefined,
    maxLtvPct: n(row.max_ltv_pct),
    maxTenureYears: row.max_tenure_years ?? undefined,
    minIncomeMonthly: row.min_income_monthly ?? undefined,
    rateAsOf: row.rate_as_of,
    sourceUrl: row.source_url ?? undefined,
    penalCharges: row.penal_charges ?? undefined,
    kfsUrl: row.kfs_url ?? undefined,
  }
}

/** Days between a rate_as_of date (YYYY-MM-DD) and now. Used to flag stale rates in admin and UI. */
export function rateAgeDays(rateAsOf: string, now: Date = new Date()): number {
  const d = new Date(`${rateAsOf}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return Infinity
  return Math.floor((now.getTime() - d.getTime()) / 86_400_000)
}
