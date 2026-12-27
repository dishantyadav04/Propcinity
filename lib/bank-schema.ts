import { z } from 'zod'
import type { CreditBand } from '@/lib/finance-engine'
import type { PRODUCT_TYPES } from '@/lib/loan-product-schema'

export type ProductType = (typeof PRODUCT_TYPES)[number]

export interface BankRecord {
  id: string
  name: string
  slug: string
  aliases: string[]
  logo_url: string | null
  is_active: boolean
  created_at: string
}

export interface LoanProductAdminRecord {
  id: string
  bank_id: string
  product_type: ProductType
  rate_by_band: Partial<Record<CreditBand, number>>
  self_employed_premium_pct: number
  woman_concession_pct: number
  processing_fee_pct: number
  processing_fee_min: number | null
  processing_fee_max: number | null
  max_ltv_pct: number | null
  max_tenure_years: number | null
  min_income_monthly: number | null
  rate_as_of: string
  source_url: string | null
  penal_charges: string | null
  kfs_url: string | null
  notes: string | null
  is_active: boolean
  updated_at: string
}

export interface BankWithProducts extends BankRecord {
  loan_products: LoanProductAdminRecord[]
}

/** Derive a URL-safe slug from a bank name. */
export function bankSlugFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

const optionalUrl = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.string().url().nullable().optional(),
)

const aliasList = z
  .array(z.string().trim().min(1).max(120))
  .max(25)
  .transform((items) => Array.from(new Set(items)))

export const bankCreateSchema = z
  .object({
    name: z.string().trim().min(1, 'Bank name is required').max(120),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens')
      .max(80)
      .optional(),
    aliases: aliasList.default([]),
    logo_url: optionalUrl,
    is_active: z.boolean().default(true),
  })
  .transform((val) => ({
    ...val,
    slug: val.slug || bankSlugFromName(val.name),
  }))
  .refine((val) => val.slug.length > 0, {
    message: 'Bank name must contain at least one letter or number',
    path: ['name'],
  })

export type BankCreateInput = z.infer<typeof bankCreateSchema>

export const bankUpdateSchema = z
  .object({
    name: z.string().trim().min(1, 'Bank name is required').max(120).optional(),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens')
      .max(80)
      .optional(),
    aliases: aliasList.optional(),
    logo_url: optionalUrl,
    is_active: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field is required to update a bank',
  })

export type BankUpdateInput = z.infer<typeof bankUpdateSchema>

export const uuidParamSchema = z.string().uuid('Invalid id')
