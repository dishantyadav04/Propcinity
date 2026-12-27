import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loanProductSchema } from '@/lib/loan-product-schema'

const checkRateLimit = vi.fn(async () => ({ limited: false as boolean, retryAfter: undefined as number | undefined }))
const isAdminAuthenticated = vi.fn(async () => true)
const logAdminAction = vi.fn(async (_req: unknown, _entry: Record<string, unknown>) => {})
const captureException = vi.fn()

const mockUser = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  phone: '+919876543210',
  phone_confirmed_at: '2026-12-27T06:00:00Z',
}

const getUser = vi.fn<() => Promise<{ data: { user: typeof mockUser | null }; error: null }>>(async () => ({
  data: { user: mockUser },
  error: null,
}))
const signInWithOtp = vi.fn<() => Promise<{ error: { status?: number; code?: string } | null }>>(async () => ({
  error: null,
}))
const verifyOtp = vi.fn<() => Promise<{ data: { user: typeof mockUser | null }; error: { message: string } | null }>>(
  async () => ({ data: { user: mockUser }, error: null }),
)

const dbProductA = {
  id: '11111111-1111-4111-8111-111111111111',
  bankName: 'Alpha Bank',
  aliases: ['AB'],
  rateByBand: { excellent: 8.5, good: 8.75, fair: 9.2 },
  selfEmployedPremiumPct: 0.25,
  processingFeePct: 0.5,
  processingFeeMin: 5000,
  processingFeeMax: 25000,
  penalCharges: '2% p.a. on overdue EMI',
  kfsUrl: 'https://alpha.example/kfs.pdf',
  rateAsOf: '2026-12-15',
}

const dbProductB = {
  id: '22222222-2222-4222-8222-222222222222',
  bankName: 'Beta Housing',
  aliases: ['BH'],
  rateByBand: { excellent: 8.35 },
  selfEmployedPremiumPct: 0,
  processingFeePct: 0,
  minIncomeMonthly: 300_000,
  rateAsOf: '2026-12-15',
}

const getActiveBankProducts = vi.fn(async () => [dbProductA, dbProductB])
const getActiveBankProductById = vi.fn(async (id: string) =>
  id === dbProductA.id ? dbProductA : id === dbProductB.id ? dbProductB : null,
)

const createLoanApplication = vi.fn(async (input: Record<string, unknown>) => ({
  id: '33333333-3333-4333-8333-333333333333',
  bankName: (input.offerSnapshot as { bankName: string }).bankName,
  productId: input.productId,
  amount: input.amount,
  propertyPrice: input.propertyPrice,
  tenureYears: input.tenureYears,
  ratePct: (input.offerSnapshot as { ratePct: number }).ratePct,
  aprPct: (input.offerSnapshot as { aprPct: number }).aprPct,
  emi: (input.offerSnapshot as { emi: number }).emi,
  processingFee: (input.offerSnapshot as { processingFee: number }).processingFee,
  rateAsOf: (input.offerSnapshot as { rateAsOf: string }).rateAsOf,
  status: 'submitted',
  consentVersion: input.consentVersion,
  consentAt: input.consentAt,
  createdAt: '2026-12-27T06:10:00Z',
  updatedAt: '2026-12-27T06:10:00Z',
  events: [],
}))
const listUserLoanApplications = vi.fn(async (_userId: string) => [])
const adminListLoanApplications = vi.fn(async () => [])
const adminUpdateLoanApplication = vi.fn(async (id: string, input: { status: string; note?: string | null }) => ({
  previousStatus: 'submitted',
  application: {
    id,
    userId: mockUser.id,
    applicantName: 'Asha Rao',
    applicantPhone: '9876543210',
    bankName: 'Alpha Bank',
    productId: dbProductA.id,
    amount: 5_000_000,
    propertyPrice: 7_000_000,
    tenureYears: 20,
    ratePct: 8.5,
    aprPct: 8.56,
    emi: 43_391,
    processingFee: 29_500,
    rateAsOf: '2026-12-15',
    status: input.status,
    consentVersion: '2026-12-v1',
    consentAt: '2026-12-27T06:10:00Z',
    createdAt: '2026-12-27T06:10:00Z',
    updatedAt: '2026-12-27T06:20:00Z',
    events: [{ id: 'ev-1', status: input.status, note: input.note ?? null, createdAt: '2026-12-27T06:20:00Z' }],
  },
}))

vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/lib/admin-auth', () => ({ isAdminAuthenticated }))
vi.mock('@/lib/admin-audit-server', () => ({ logAdminAction }))
vi.mock('@/lib/rate-limit', () => ({
  loanMatchLimiter: null,
  loanOtpSendIpLimiter: null,
  loanOtpSendPhoneLimiter: null,
  loanOtpVerifyLimiter: null,
  loanOtpVerifyPhoneLimiter: null,
  loanApplyLimiter: null,
  leadsLimiter: null,
  getClientIp: () => '127.0.0.1',
  checkRateLimit,
}))
vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser, signInWithOtp, verifyOtp },
  })),
  createAdminSupabaseClient: vi.fn(() => null),
  createStaticSupabaseClient: vi.fn(() => null),
}))
vi.mock('@/services/loan-products', () => ({
  getActiveBankProducts,
  getActiveBankProductById,
}))
vi.mock('@/services/loan-applications', async () => {
  const actual = await vi.importActual<typeof import('@/services/loan-applications')>('@/services/loan-applications')
  return {
    DuplicateOpenApplicationError: actual.DuplicateOpenApplicationError,
    createLoanApplication,
    listUserLoanApplications,
    adminListLoanApplications,
    adminUpdateLoanApplication,
  }
})

const validApplyBody = {
  productId: dbProductA.id,
  name: 'Asha Rao',
  phone: '9876543210',
  amount: 5_000_000,
  propertyPrice: 7_000_000,
  tenureYears: 20,
  monthlyIncome: 200_000,
  coApplicantIncome: 0,
  existingEmis: 0,
  age: 32,
  employment: 'salaried',
  creditBand: 'excellent',
  consentAccepted: true,
  consentVersion: '2026-12-v1',
}

describe('POST /api/loans/match', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    checkRateLimit.mockResolvedValue({ limited: false, retryAfter: undefined })
  })

  it('returns matched offers sorted by APR plus unmatched lenders with reasons', async () => {
    const { POST } = await import('@/app/api/loans/match/route')
    const res = await POST(
      new NextRequest('http://localhost/api/loans/match', {
        method: 'POST',
        body: JSON.stringify({
          amount: 5_000_000,
          propertyPrice: 7_000_000,
          tenureYears: 20,
          monthlyIncome: 200_000,
          age: 32,
          employment: 'salaried',
          creditBand: 'excellent',
        }),
      }),
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.defaultSort).toBe('apr_asc')
    expect(data.borrowerFee).toBe(0)
    expect(data.matched).toHaveLength(1)
    expect(data.matched[0].bankName).toBe('Alpha Bank')
    expect(data.matched[0].aprPct).toBeGreaterThan(data.matched[0].ratePct)
    expect(data.matched[0].kfsUrl).toBe('https://alpha.example/kfs.pdf')
    expect(data.unmatched).toEqual([
      { bankName: 'Beta Housing', reason: 'Income is below the lender minimum' },
    ])
  })

  it('enforces rate limiting with 429', async () => {
    checkRateLimit.mockResolvedValueOnce({ limited: true, retryAfter: 45 })
    const { POST } = await import('@/app/api/loans/match/route')
    const res = await POST(
      new NextRequest('http://localhost/api/loans/match', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    )
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('45')
  })
})

describe('OTP routes security', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    checkRateLimit.mockResolvedValue({ limited: false, retryAfter: undefined })
  })

  it('enforces per-phone rate limit on OTP send to prevent SMS pumping', async () => {
    checkRateLimit
      .mockResolvedValueOnce({ limited: false, retryAfter: undefined }) // IP ok
      .mockResolvedValueOnce({ limited: true, retryAfter: 900 }) // phone blocked
    const { POST } = await import('@/app/api/loans/otp/send/route')
    const res = await POST(
      new NextRequest('http://localhost/api/loans/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: '9876543210' }),
      }),
    )
    expect(res.status).toBe(429)
    expect(signInWithOtp).not.toHaveBeenCalled()
  })

  it('enforces per-phone brute-force limit on OTP verify and never fakes verification', async () => {
    checkRateLimit
      .mockResolvedValueOnce({ limited: false, retryAfter: undefined }) // ip+phone ok
      .mockResolvedValueOnce({ limited: true, retryAfter: 600 }) // phone-only blocked
    const { POST } = await import('@/app/api/loans/otp/verify/route')
    const res = await POST(
      new NextRequest('http://localhost/api/loans/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: '9876543210', token: '123456' }),
      }),
    )
    expect(res.status).toBe(429)
    expect(verifyOtp).not.toHaveBeenCalled()

    verifyOtp.mockResolvedValueOnce({ data: { user: null }, error: { message: 'Invalid token' } })
    const bad = await POST(
      new NextRequest('http://localhost/api/loans/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: '9876543210', token: '000000' }),
      }),
    )
    expect(bad.status).toBe(401)
  })
})

describe('/api/loans/applications security & server recomputation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    checkRateLimit.mockResolvedValue({ limited: false, retryAfter: undefined })
    getUser.mockResolvedValue({ data: { user: mockUser }, error: null })
  })

  it('prevents unauthenticated reads and scopes GET strictly to authenticated user.id (no IDOR)', async () => {
    const { GET } = await import('@/app/api/loans/applications/route')

    getUser.mockResolvedValueOnce({ data: { user: null }, error: null })
    const unauth = await GET()
    expect(unauth.status).toBe(401)

    const ok = await GET()
    expect(ok.status).toBe(200)
    expect(listUserLoanApplications).toHaveBeenCalledWith(mockUser.id)
  })

  it('rejects client-forged rates/fees and Aadhaar/PAN fields via strict Zod schema', async () => {
    const { POST } = await import('@/app/api/loans/applications/route')

    const forgedRate = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify({ ...validApplyBody, ratePct: 1.5, aprPct: 1.5 }),
      }),
    )
    expect(forgedRate.status).toBe(400)
    expect(createLoanApplication).not.toHaveBeenCalled()

    const withPan = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify({ ...validApplyBody, pan: 'ABCDE1234F' }),
      }),
    )
    expect(withPan.status).toBe(400)
    expect(createLoanApplication).not.toHaveBeenCalled()
  })

  it('allows guest submission with userId=null, rejects honeypot spam, and ignores client userId attempts', async () => {
    const { POST } = await import('@/app/api/loans/applications/route')

    getUser.mockResolvedValueOnce({ data: { user: null }, error: null })
    const guestRes = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify(validApplyBody),
      }),
    )
    expect(guestRes.status).toBe(201)
    const guestData = await guestRes.json()
    expect(guestData.isGuest).toBe(true)
    expect(guestData.referenceNumber).toMatch(/^LN-/)
    const callArg = createLoanApplication.mock.calls[0][0] as { userId: string | null }
    expect(callArg.userId).toBeNull()

    // Honeypot filled by bot -> 400
    const botRes = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify({ ...validApplyBody, website: 'http://spam.bot' }),
      }),
    )
    expect(botRes.status).toBe(400)

    // Client trying to inject userId -> rejected by .strict()
    const forgedUser = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify({ ...validApplyBody, userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }),
      }),
    )
    expect(forgedUser.status).toBe(400)
  })

  it('recomputes offer on server from DB product and blocks duplicate open applications with 409', async () => {
    const { POST } = await import('@/app/api/loans/applications/route')

    const created = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify(validApplyBody),
      }),
    )
    expect(created.status).toBe(201)
    expect(createLoanApplication).toHaveBeenCalledTimes(1)
    const callArg = createLoanApplication.mock.calls[0][0] as {
      offerSnapshot: { ratePct: number; aprPct: number; processingFee: number }
    }
    expect(callArg.offerSnapshot.ratePct).toBe(8.5)
    expect(callArg.offerSnapshot.aprPct).toBeGreaterThan(8.5)
    expect(callArg.offerSnapshot.processingFee).toBe(29_500)

    const { DuplicateOpenApplicationError } = await import('@/services/loan-applications')
    createLoanApplication.mockRejectedValueOnce(new DuplicateOpenApplicationError())
    const dup = await POST(
      new NextRequest('http://localhost/api/loans/applications', {
        method: 'POST',
        body: JSON.stringify(validApplyBody),
      }),
    )
    expect(dup.status).toBe(409)
  })
})

describe('/api/admin/applications auth & audit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)
  })

  it('rejects unauthenticated requests on GET and PATCH', async () => {
    isAdminAuthenticated.mockResolvedValue(false)
    const { GET } = await import('@/app/api/admin/applications/route')
    const { PATCH } = await import('@/app/api/admin/applications/[id]/route')

    const getRes = await GET(new NextRequest('http://localhost/api/admin/applications'))
    expect(getRes.status).toBe(401)

    const patchRes = await PATCH(
      new NextRequest('http://localhost/api/admin/applications/33333333-3333-4333-8333-333333333333', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'under_review', note: 'Checking docs' }),
      }),
      { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) },
    )
    expect(patchRes.status).toBe(401)
  })

  it('updates status and writes audit log without PII', async () => {
    const { PATCH } = await import('@/app/api/admin/applications/[id]/route')
    const res = await PATCH(
      new NextRequest('http://localhost/api/admin/applications/33333333-3333-4333-8333-333333333333', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'under_review', note: 'Verified bank statements' }),
      }),
      { params: Promise.resolve({ id: '33333333-3333-4333-8333-333333333333' }) },
    )
    expect(res.status).toBe(200)
    expect(logAdminAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'loan_application.status_updated',
        entityType: 'loan_application',
      }),
    )
    const auditEntry = logAdminAction.mock.calls[0][1] as Record<string, unknown>
    expect(JSON.stringify(auditEntry)).not.toContain('9876543210')
    expect(JSON.stringify(auditEntry)).not.toContain('Asha Rao')
  })
})

describe('loanProductSchema URL safety', () => {
  it('rejects javascript: URLs in kfs_url and source_url', () => {
    const base = {
      bank_id: '11111111-1111-4111-8111-111111111111',
      rate_by_band: { excellent: 8.5 },
      processing_fee_pct: 0.5,
      rate_as_of: '2026-12-01',
    }
    expect(loanProductSchema.safeParse({ ...base, kfs_url: 'javascript:alert(1)' }).success).toBe(false)
    expect(loanProductSchema.safeParse({ ...base, source_url: 'javascript:alert(1)' }).success).toBe(false)
    expect(
      loanProductSchema.safeParse({
        ...base,
        kfs_url: 'https://bank.example/kfs.pdf',
        penal_charges: '2% p.a. on overdue EMI',
      }).success,
    ).toBe(true)
  })
})
