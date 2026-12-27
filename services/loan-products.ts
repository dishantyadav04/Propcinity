import { createAdminSupabaseClient, createStaticSupabaseClient } from '@/lib/supabase-server'
import { cached } from '@/lib/server-cache'
import { toBankProduct, type LoanProductInput, type LoanProductRow } from '@/lib/loan-product-schema'
import type { BankProduct } from '@/lib/finance-engine'
import type {
  BankCreateInput,
  BankRecord,
  BankUpdateInput,
  BankWithProducts,
  LoanProductAdminRecord,
  ProductType,
} from '@/lib/bank-schema'

const PUBLIC_PRODUCTS_CACHE_KEY = 'loans:products'
const PUBLIC_PRODUCTS_TTL_MS = 5 * 60 * 1000
const PUBLIC_PRODUCTS_SWR_MS = 60 * 60 * 1000

const SELECT =
  'id, product_type, rate_by_band, self_employed_premium_pct, woman_concession_pct, processing_fee_pct, processing_fee_min, ' +
  'processing_fee_max, max_ltv_pct, max_tenure_years, min_income_monthly, rate_as_of, source_url, ' +
  'penal_charges, kfs_url, banks!inner(name, aliases, logo_url)'

const ADMIN_PRODUCT_SELECT =
  'id, bank_id, product_type, rate_by_band, self_employed_premium_pct, woman_concession_pct, processing_fee_pct, processing_fee_min, ' +
  'processing_fee_max, max_ltv_pct, max_tenure_years, min_income_monthly, rate_as_of, source_url, ' +
  'penal_charges, kfs_url, notes, is_active, updated_at'

export class DuplicateRecordError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DuplicateRecordError'
  }
}

function toNumber(v: number | string | null | undefined, fallback: number): number {
  if (v == null || v === '') return fallback
  const parsed = Number(v)
  return Number.isFinite(parsed) ? parsed : fallback
}

function toNullableNumber(v: number | string | null | undefined): number | null {
  if (v == null || v === '') return null
  const parsed = Number(v)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeAdminProduct(row: Record<string, unknown>): LoanProductAdminRecord {
  return {
    id: String(row.id),
    bank_id: String(row.bank_id),
    product_type: String(row.product_type) as ProductType,
    rate_by_band: (row.rate_by_band as LoanProductAdminRecord['rate_by_band']) ?? {},
    self_employed_premium_pct: toNumber(row.self_employed_premium_pct as number | string | null, 0),
    woman_concession_pct: toNumber(row.woman_concession_pct as number | string | null, 0),
    processing_fee_pct: toNumber(row.processing_fee_pct as number | string | null, 0),
    processing_fee_min: toNullableNumber(row.processing_fee_min as number | string | null),
    processing_fee_max: toNullableNumber(row.processing_fee_max as number | string | null),
    max_ltv_pct: toNullableNumber(row.max_ltv_pct as number | string | null),
    max_tenure_years: toNullableNumber(row.max_tenure_years as number | string | null),
    min_income_monthly: toNullableNumber(row.min_income_monthly as number | string | null),
    rate_as_of: String(row.rate_as_of),
    source_url: typeof row.source_url === 'string' ? row.source_url : null,
    penal_charges: typeof row.penal_charges === 'string' ? row.penal_charges : null,
    kfs_url: typeof row.kfs_url === 'string' ? row.kfs_url : null,
    notes: typeof row.notes === 'string' ? row.notes : null,
    is_active: Boolean(row.is_active),
    updated_at: String(row.updated_at),
  }
}

// ─── PUBLIC READS (anon key + RLS) ────────────────────────────────────────────

async function fetchActiveBankProducts(productType: ProductType | 'all' = 'home_loan'): Promise<BankProduct[]> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) return []

  let query = supabase
    .from('loan_products')
    .select(SELECT)
    .eq('is_active', true)
    .eq('banks.is_active', true)

  if (productType !== 'all') {
    query = query.eq('product_type', productType)
  }

  const { data, error } = await query

  if (error) throw error

  return ((data ?? []) as unknown as LoanProductRow[])
    .map(toBankProduct)
    .filter((p): p is BankProduct => p !== null)
}

export async function getActiveBankProducts(productType: ProductType | 'all' = 'home_loan'): Promise<BankProduct[]> {
  const key = productType === 'home_loan' ? PUBLIC_PRODUCTS_CACHE_KEY : `${PUBLIC_PRODUCTS_CACHE_KEY}:${productType}`
  return cached(key, PUBLIC_PRODUCTS_TTL_MS, () => fetchActiveBankProducts(productType), {
    staleWhileRevalidateMs: PUBLIC_PRODUCTS_SWR_MS,
  })
}

/**
 * Uncached lookup of a single active home-loan product by id.
 * Used during application submission so server-side offer recomputation never relies on stale cache.
 */
export async function getActiveBankProductById(productId: string): Promise<BankProduct | null> {
  const supabase = createAdminSupabaseClient() ?? createStaticSupabaseClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('loan_products')
    .select(SELECT)
    .eq('id', productId)
    .eq('is_active', true)
    .eq('product_type', 'home_loan')
    .eq('banks.is_active', true)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return toBankProduct(data as unknown as LoanProductRow)
}

// ─── ADMIN READS & WRITES (service role) ─────────────────────────────────────

function requireAdminClient() {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase admin client unavailable')
  return supabase
}

export async function adminListBanksWithProducts(): Promise<BankWithProducts[]> {
  const supabase = requireAdminClient()
  const { data, error } = await supabase
    .from('banks')
    .select(`id, name, slug, aliases, logo_url, is_active, created_at, loan_products(${ADMIN_PRODUCT_SELECT})`)
    .order('name', { ascending: true })

  if (error) throw new Error(error.message)

  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    aliases: Array.isArray(row.aliases) ? (row.aliases as string[]) : [],
    logo_url: typeof row.logo_url === 'string' ? row.logo_url : null,
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
    loan_products: Array.isArray(row.loan_products)
      ? (row.loan_products as Record<string, unknown>[]).map(normalizeAdminProduct)
      : [],
  }))
}

export async function adminCreateBank(input: BankCreateInput): Promise<BankRecord> {
  const supabase = requireAdminClient()
  const { data, error } = await supabase
    .from('banks')
    .insert({
      name: input.name,
      slug: input.slug,
      aliases: input.aliases,
      logo_url: input.logo_url ?? null,
      is_active: input.is_active,
    })
    .select('id, name, slug, aliases, logo_url, is_active, created_at')
    .single()

  if (error) {
    if (error.code === '23505') throw new DuplicateRecordError('A bank with this name or slug already exists')
    throw new Error(error.message)
  }

  return data as BankRecord
}

export async function adminUpdateBank(id: string, input: BankUpdateInput): Promise<BankRecord> {
  const supabase = requireAdminClient()
  const payload: Record<string, unknown> = {}
  if (input.name !== undefined) payload.name = input.name
  if (input.slug !== undefined) payload.slug = input.slug
  if (input.aliases !== undefined) payload.aliases = input.aliases
  if (input.logo_url !== undefined) payload.logo_url = input.logo_url ?? null
  if (input.is_active !== undefined) payload.is_active = input.is_active

  const { data, error } = await supabase
    .from('banks')
    .update(payload)
    .eq('id', id)
    .select('id, name, slug, aliases, logo_url, is_active, created_at')
    .single()

  if (error) {
    if (error.code === '23505') throw new DuplicateRecordError('A bank with this name or slug already exists')
    throw new Error(error.message)
  }

  return data as BankRecord
}

export async function adminDeleteBank(id: string): Promise<void> {
  const supabase = requireAdminClient()
  const { error } = await supabase.from('banks').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function adminListLoanProducts(bankId?: string): Promise<LoanProductAdminRecord[]> {
  const supabase = requireAdminClient()
  let query = supabase
    .from('loan_products')
    .select(ADMIN_PRODUCT_SELECT)
    .order('updated_at', { ascending: false })

  if (bankId) query = query.eq('bank_id', bankId)

  const { data, error } = await query
  if (error) throw new Error(error.message)

  return ((data ?? []) as unknown as Record<string, unknown>[]).map(normalizeAdminProduct)
}

export async function adminCreateLoanProduct(input: LoanProductInput): Promise<LoanProductAdminRecord> {
  const supabase = requireAdminClient()
  const { data, error } = await supabase
    .from('loan_products')
    .insert({
      bank_id: input.bank_id,
      product_type: input.product_type,
      rate_by_band: input.rate_by_band,
      self_employed_premium_pct: input.self_employed_premium_pct,
      woman_concession_pct: input.woman_concession_pct ?? 0,
      processing_fee_pct: input.processing_fee_pct,
      processing_fee_min: input.processing_fee_min ?? null,
      processing_fee_max: input.processing_fee_max ?? null,
      max_ltv_pct: input.max_ltv_pct ?? null,
      max_tenure_years: input.max_tenure_years ?? null,
      min_income_monthly: input.min_income_monthly ?? null,
      rate_as_of: input.rate_as_of,
      source_url: input.source_url ?? null,
      penal_charges: input.penal_charges ?? null,
      kfs_url: input.kfs_url ?? null,
      notes: input.notes ?? null,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .select(ADMIN_PRODUCT_SELECT)
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new DuplicateRecordError('This bank already has a product of that type')
    }
    throw new Error(error.message)
  }

  return normalizeAdminProduct(data as unknown as Record<string, unknown>)
}

export async function adminUpdateLoanProduct(
  id: string,
  input: LoanProductInput,
): Promise<LoanProductAdminRecord> {
  const supabase = requireAdminClient()
  const { data, error } = await supabase
    .from('loan_products')
    .update({
      bank_id: input.bank_id,
      product_type: input.product_type,
      rate_by_band: input.rate_by_band,
      self_employed_premium_pct: input.self_employed_premium_pct,
      woman_concession_pct: input.woman_concession_pct ?? 0,
      processing_fee_pct: input.processing_fee_pct,
      processing_fee_min: input.processing_fee_min ?? null,
      processing_fee_max: input.processing_fee_max ?? null,
      max_ltv_pct: input.max_ltv_pct ?? null,
      max_tenure_years: input.max_tenure_years ?? null,
      min_income_monthly: input.min_income_monthly ?? null,
      rate_as_of: input.rate_as_of,
      source_url: input.source_url ?? null,
      penal_charges: input.penal_charges ?? null,
      kfs_url: input.kfs_url ?? null,
      notes: input.notes ?? null,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(ADMIN_PRODUCT_SELECT)
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new DuplicateRecordError('This bank already has a product of that type')
    }
    throw new Error(error.message)
  }

  return normalizeAdminProduct(data as unknown as Record<string, unknown>)
}

export async function adminDeleteLoanProduct(id: string): Promise<void> {
  const supabase = requireAdminClient()
  const { error } = await supabase.from('loan_products').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
