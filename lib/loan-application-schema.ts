import { z } from 'zod'

export const LOAN_APPLICATION_STATUSES = [
  'submitted',
  'documents_pending',
  'under_review',
  'sanctioned',
  'disbursed',
  'rejected',
  'withdrawn',
] as const

export type LoanApplicationStatusValue = (typeof LOAN_APPLICATION_STATUSES)[number]

export const OPEN_LOAN_APPLICATION_STATUSES: LoanApplicationStatusValue[] = [
  'submitted',
  'documents_pending',
  'under_review',
  'sanctioned',
]

export const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')

export const loanMatchRequestSchema = z
  .object({
    amount: z.number().int().min(100_000, 'Minimum loan amount is Rs 1,00,000').max(200_000_000),
    propertyPrice: z.number().int().min(100_000, 'Enter property value').max(500_000_000),
    tenureYears: z.number().int().min(1).max(40),
    monthlyIncome: z.number().int().min(1, 'Monthly income is required').max(50_000_000),
    coApplicantIncome: z.number().int().min(0).max(50_000_000).optional().default(0),
    existingEmis: z.number().int().min(0).max(20_000_000).optional().default(0),
    age: z.number().int().min(18).max(80),
    employment: z.enum(['salaried', 'self_employed']),
    creditBand: z.enum(['excellent', 'good', 'fair', 'poor', 'unknown']),
  })
  .strict()

export type LoanMatchRequestInput = z.infer<typeof loanMatchRequestSchema>

export const loanOtpSendSchema = z
  .object({
    phone: indianMobileSchema,
  })
  .strict()

export const loanOtpVerifySchema = z
  .object({
    phone: indianMobileSchema,
    token: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  })
  .strict()

/**
 * Strict schema for submitting a loan application.
 * Client-supplied rates/EMIs/fees are deliberately rejected by `.strict()` —
 * all offer numbers are recomputed on the server from the database product.
 * Aadhaar and PAN numbers are deliberately not collected in this phase.
 */
export const loanApplicationCreateSchema = z
  .object({
    productId: z.string().uuid('Select a valid lender product'),
    name: z.string().trim().min(2, 'Full name is required').max(120),
    phone: indianMobileSchema,
    amount: z.number().int().min(100_000).max(200_000_000),
    propertyPrice: z.number().int().min(100_000).max(500_000_000),
    tenureYears: z.number().int().min(1).max(40),
    monthlyIncome: z.number().int().min(1).max(50_000_000),
    coApplicantIncome: z.number().int().min(0).max(50_000_000).optional().default(0),
    existingEmis: z.number().int().min(0).max(20_000_000).optional().default(0),
    age: z.number().int().min(21).max(75),
    employment: z.enum(['salaried', 'self_employed']),
    creditBand: z.enum(['excellent', 'good', 'fair', 'poor', 'unknown']),
    loanPurpose: z.enum(['home_purchase', 'balance_transfer', 'construction']).optional().default('home_purchase'),
    propertyStage: z
      .enum(['under_construction', 'ready_to_move', 'resale', 'plot_construction'])
      .optional()
      .default('under_construction'),
    propertyCity: z.string().trim().min(2).max(80).optional().default('Pune'),
    consentAccepted: z.literal(true, {
      errorMap: () => ({ message: 'Explicit consent is required to submit your application' }),
    }),
    consentVersion: z.string().trim().min(2).max(40),
    /** Honeypot field — must stay empty; bots filling it are rejected. */
    website: z.string().max(0, 'Invalid submission').optional(),
  })
  .strict()
  .refine((d) => d.propertyPrice >= d.amount, {
    message: 'Property price must be at least the requested loan amount',
    path: ['propertyPrice'],
  })

export type LoanApplicationCreateInput = z.infer<typeof loanApplicationCreateSchema>

export const adminApplicationPatchSchema = z
  .object({
    status: z.enum(LOAN_APPLICATION_STATUSES).optional(),
    note: z.string().trim().max(500).nullable().optional(),
    assigned_to: z.string().uuid().nullable().optional(),
    next_follow_up_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine(
    (d) =>
      d.status !== undefined ||
      d.assigned_to !== undefined ||
      d.next_follow_up_at !== undefined ||
      Boolean(d.note?.trim()),
    { message: 'Provide at least one field to update' },
  )

export type AdminApplicationPatchInput = z.infer<typeof adminApplicationPatchSchema>
