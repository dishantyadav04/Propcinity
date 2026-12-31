import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bankCreateSchema, bankSlugFromName, bankUpdateSchema } from '@/lib/bank-schema'

const isAdminAuthenticated = vi.fn(async () => true)
const invalidateCache = vi.fn(async () => {})
const logAdminAction = vi.fn(async () => {})
const captureException = vi.fn()
const checkRateLimit = vi.fn(async () => ({ limited: false as boolean, retryAfter: undefined as number | undefined }))

const getActiveBankProducts = vi.fn(async () => [
  {
    id: '22222222-2222-4222-8222-222222222222',
    bankName: 'Demo Bank',
    aliases: ['DB'],
    rateByBand: { good: 8.6 },
    selfEmployedPremiumPct: 0,
    processingFeePct: 0.5,
    rateAsOf: '2026-12-01',
  },
])
const adminListBanksWithProducts = vi.fn(async () => [])
const adminCreateBank = vi.fn(async (input: { name: string; slug: string; aliases: string[]; logo_url?: string | null; is_active: boolean }) => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: input.name,
  slug: input.slug,
  aliases: input.aliases,
  logo_url: input.logo_url ?? null,
  is_active: input.is_active,
  created_at: '2026-12-13T00:00:00Z',
}))
const adminUpdateBank = vi.fn(async (id: string, input: { name?: string }) => ({
  id,
  name: input.name ?? 'Demo Bank',
  slug: 'demo-bank',
  aliases: [],
  logo_url: null,
  is_active: true,
  created_at: '2026-12-13T00:00:00Z',
}))
const adminDeleteBank = vi.fn(async () => {})
const adminListLoanProducts = vi.fn(async () => [])
const adminCreateLoanProduct = vi.fn(async (input: Record<string, unknown>) => ({
  id: '22222222-2222-4222-8222-222222222222',
  ...input,
  updated_at: '2026-12-13T00:00:00Z',
}))
const adminUpdateLoanProduct = vi.fn(async (id: string, input: Record<string, unknown>) => ({
  id,
  ...input,
  updated_at: '2026-12-13T00:00:00Z',
}))
const adminDeleteLoanProduct = vi.fn(async () => {})

vi.mock('@/lib/admin-auth', () => ({ isAdminAuthenticated }))
vi.mock('@/lib/server-cache', () => ({ invalidateCache }))
vi.mock('@/lib/admin-audit-server', () => ({ logAdminAction }))
vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/lib/rate-limit', () => ({
  publicReadLimiter: null,
  checkRateLimit,
  getClientIp: () => '127.0.0.1',
}))
vi.mock('@/services/loan-products', async () => {
  const actual = await vi.importActual<typeof import('@/services/loan-products')>('@/services/loan-products')
  return {
    DuplicateRecordError: actual.DuplicateRecordError,
    getActiveBankProducts,
    adminListBanksWithProducts,
    adminCreateBank,
    adminUpdateBank,
    adminDeleteBank,
    adminListLoanProducts,
    adminCreateLoanProduct,
    adminUpdateLoanProduct,
    adminDeleteLoanProduct,
  }
})

const BANK_ID = '11111111-1111-4111-8111-111111111111'
const PRODUCT_ID = '22222222-2222-4222-8222-222222222222'

const validProductBody = {
  bank_id: BANK_ID,
  product_type: 'home_loan',
  rate_by_band: { excellent: 8.4, good: 8.6 },
  self_employed_premium_pct: 0.25,
  processing_fee_pct: 0.5,
  processing_fee_min: 5000,
  processing_fee_max: 25000,
  rate_as_of: '2026-12-01',
}

describe('bank-schema', () => {
  it('derives clean slugs and deduplicates aliases', () => {
    expect(bankSlugFromName('State Bank of India (SBI)')).toBe('state-bank-of-india-sbi')
    const parsed = bankCreateSchema.parse({
      name: 'State Bank of India',
      aliases: ['SBI', 'SBI', 'SBI Home Loans'],
      logo_url: '',
    })
    expect(parsed.slug).toBe('state-bank-of-india')
    expect(parsed.aliases).toEqual(['SBI', 'SBI Home Loans'])
    expect(parsed.logo_url).toBeNull()
    expect(parsed.is_active).toBe(true)
  })

  it('rejects empty bank name and empty update payloads', () => {
    expect(bankCreateSchema.safeParse({ name: '   ' }).success).toBe(false)
    expect(bankUpdateSchema.safeParse({}).success).toBe(false)
  })
})

describe('GET /api/loan-products', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    checkRateLimit.mockResolvedValue({ limited: false, retryAfter: undefined })
  })

  it('returns active bank products with public cache headers', async () => {
    const { GET } = await import('@/app/api/loan-products/route')
    const res = await GET(new NextRequest('http://localhost/api/loan-products'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=3600')
    const data = await res.json()
    expect(data.products).toHaveLength(1)
  })

  it('logs a warning without values when no active loan products load', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    getActiveBankProducts.mockResolvedValueOnce([])
    const { GET } = await import('@/app/api/loan-products/route')
    const res = await GET(new NextRequest('http://localhost/api/loan-products'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ products: [] })
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('[api/loan-products] No active loan products loaded'))
    warnSpy.mockRestore()
  })

  it('returns 429 when rate-limited', async () => {
    checkRateLimit.mockResolvedValueOnce({ limited: true, retryAfter: 30 })
    const { GET } = await import('@/app/api/loan-products/route')
    const res = await GET(new NextRequest('http://localhost/api/loan-products'))
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('30')
  })

  it('returns 500 and reports to Sentry on unexpected errors', async () => {
    getActiveBankProducts.mockRejectedValueOnce(new Error('db down'))
    const { GET } = await import('@/app/api/loan-products/route')
    const res = await GET(new NextRequest('http://localhost/api/loan-products'))
    expect(res.status).toBe(500)
    expect(captureException).toHaveBeenCalledTimes(1)
  })
})

describe('/api/admin/banks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)
  })

  it('rejects unauthenticated requests with 401', async () => {
    isAdminAuthenticated.mockResolvedValueOnce(false)
    const { GET } = await import('@/app/api/admin/banks/route')
    const res = await GET(new NextRequest('http://localhost/api/admin/banks'))
    expect(res.status).toBe(401)
  })

  it('validates POST body and invalidates cache + logs audit on creation', async () => {
    const { POST } = await import('@/app/api/admin/banks/route')

    const bad = await POST(
      new NextRequest('http://localhost/api/admin/banks', {
        method: 'POST',
        body: JSON.stringify({ name: '' }),
      }),
    )
    expect(bad.status).toBe(400)
    expect(adminCreateBank).not.toHaveBeenCalled()

    const ok = await POST(
      new NextRequest('http://localhost/api/admin/banks', {
        method: 'POST',
        body: JSON.stringify({ name: 'Demo Bank', aliases: ['DB'] }),
      }),
    )
    expect(ok.status).toBe(201)
    expect(invalidateCache).toHaveBeenCalledWith('loans:products')
    expect(invalidateCache).toHaveBeenCalledWith('loans:banks')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'bank.created', entityType: 'bank', entityId: BANK_ID }),
    )
  })

  it('validates id and payload on PATCH and invalidates cache', async () => {
    const { PATCH } = await import('@/app/api/admin/banks/route')

    const badId = await PATCH(
      new NextRequest('http://localhost/api/admin/banks?id=not-a-uuid', {
        method: 'PATCH',
        body: JSON.stringify({ is_active: false }),
      }),
    )
    expect(badId.status).toBe(400)

    const ok = await PATCH(
      new NextRequest(`http://localhost/api/admin/banks?id=${BANK_ID}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: false }),
      }),
    )
    expect(ok.status).toBe(200)
    expect(invalidateCache).toHaveBeenCalledWith('loans:products')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'bank.updated', entityType: 'bank' }),
    )
  })

  it('returns 409 on duplicate bank name/slug', async () => {
    const { DuplicateRecordError } = await import('@/services/loan-products')
    adminCreateBank.mockRejectedValueOnce(new DuplicateRecordError('Duplicate'))
    const { POST } = await import('@/app/api/admin/banks/route')
    const res = await POST(
      new NextRequest('http://localhost/api/admin/banks', {
        method: 'POST',
        body: JSON.stringify({ name: 'Demo Bank' }),
      }),
    )
    expect(res.status).toBe(409)
  })
})

describe('/api/admin/loan-products', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)
  })

  it('rejects unauthenticated requests with 401', async () => {
    isAdminAuthenticated.mockResolvedValueOnce(false)
    const { POST } = await import('@/app/api/admin/loan-products/route')
    const res = await POST(
      new NextRequest('http://localhost/api/admin/loan-products', {
        method: 'POST',
        body: JSON.stringify(validProductBody),
      }),
    )
    expect(res.status).toBe(401)
  })

  it('rejects invalid payloads (missing rates, min > max fee, bad date) with 400', async () => {
    const { POST } = await import('@/app/api/admin/loan-products/route')

    const emptyRates = await POST(
      new NextRequest('http://localhost/api/admin/loan-products', {
        method: 'POST',
        body: JSON.stringify({ ...validProductBody, rate_by_band: {} }),
      }),
    )
    expect(emptyRates.status).toBe(400)

    const invertedFees = await POST(
      new NextRequest('http://localhost/api/admin/loan-products', {
        method: 'POST',
        body: JSON.stringify({ ...validProductBody, processing_fee_min: 30000, processing_fee_max: 10000 }),
      }),
    )
    expect(invertedFees.status).toBe(400)

    const badDate = await POST(
      new NextRequest('http://localhost/api/admin/loan-products', {
        method: 'POST',
        body: JSON.stringify({ ...validProductBody, rate_as_of: '12/01/2026' }),
      }),
    )
    expect(badDate.status).toBe(400)
    expect(adminCreateLoanProduct).not.toHaveBeenCalled()
  })

  it('creates, updates, and deletes loan products with cache invalidation and audit logs', async () => {
    const { POST, PATCH, DELETE } = await import('@/app/api/admin/loan-products/route')

    const created = await POST(
      new NextRequest('http://localhost/api/admin/loan-products', {
        method: 'POST',
        body: JSON.stringify(validProductBody),
      }),
    )
    expect(created.status).toBe(201)
    expect(invalidateCache).toHaveBeenCalledWith('loans:products')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'loan_product.created', entityType: 'loan_product' }),
    )

    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)

    const updated = await PATCH(
      new NextRequest(`http://localhost/api/admin/loan-products?id=${PRODUCT_ID}`, {
        method: 'PATCH',
        body: JSON.stringify(validProductBody),
      }),
    )
    expect(updated.status).toBe(200)
    expect(invalidateCache).toHaveBeenCalledWith('loans:products')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'loan_product.updated', entityType: 'loan_product' }),
    )

    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)

    const deleted = await DELETE(
      new NextRequest(`http://localhost/api/admin/loan-products?id=${PRODUCT_ID}`, {
        method: 'DELETE',
      }),
    )
    expect(deleted.status).toBe(200)
    expect(invalidateCache).toHaveBeenCalledWith('loans:products')
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'loan_product.deleted', entityType: 'loan_product' }),
    )
  })
})
