import type { CreditBand, EmploymentType } from '@/lib/finance-engine'
import type { BankCategory } from '@/lib/loans-helpers'

export const DEFAULT_LOAN_CONSENT_VERSION = '2026-12-v1'

export const DEFAULT_LOAN_CONSENT_TEXT =
  'I authorize Propcinity to record my home loan enquiry and share my contact details and loan requirement with the lender I select. I understand Propcinity charges no fee to borrowers, does not guarantee loan approval, and final terms depend on the lender’s Key Fact Statement and underwriting.'

export interface LenderDirectoryItem {
  id: string
  bankName: string
  bankLogoUrl?: string | null
  category?: BankCategory
  minRatePct?: number | null
  rateAsOf: string
  sourceUrl?: string | null
  kfsUrl?: string | null
}

export interface MatchedLoanOffer {
  productId: string
  bankName: string
  bankLogoUrl?: string | null
  category?: BankCategory
  ratePct: number
  aprPct: number
  emi: number
  processingFee: number
  tenureMonths: number
  penalCharges?: string | null
  kfsUrl?: string | null
  sourceUrl?: string | null
  rateAsOf: string
  matchReasons: string[]
}

export interface UnmatchedLender {
  bankName: string
  reason: string
}

export type LoanPurpose = 'home_purchase' | 'balance_transfer' | 'construction'
export type PropertyStage = 'under_construction' | 'ready_to_move' | 'resale' | 'plot_construction'

export interface LoanApplyFormValues {
  loanPurpose: LoanPurpose
  loanAmount: number
  tenureYears: number
  propertyPrice: number
  propertyStage: PropertyStage
  propertyCity: string
  propertyIdentified: boolean
  monthlyIncome: number
  coApplicantIncome: number
  existingEmis: number
  age: number
  employment: EmploymentType
  creditBand: CreditBand
  fullName: string
  phone: string
  otpCode: string
  consentAccepted: boolean
}

export type LoanApplicationStatus =
  | 'submitted'
  | 'documents_pending'
  | 'under_review'
  | 'sanctioned'
  | 'disbursed'
  | 'rejected'
  | 'withdrawn'

export interface LoanApplicationEventItem {
  id: string
  status: LoanApplicationStatus
  note: string | null
  createdAt: string
}

export interface LoanApplicationRecord {
  id: string
  bankName: string
  productId: string | null
  amount: number
  propertyPrice: number
  tenureYears: number
  ratePct: number
  aprPct: number
  emi: number
  processingFee: number
  rateAsOf: string
  status: LoanApplicationStatus
  consentVersion: string
  consentAt: string
  createdAt: string
  updatedAt: string
  events: LoanApplicationEventItem[]
}

export type LoanDocumentStatus = 'not_started' | 'ready' | 'uploaded' | 'verified'

export interface LoanDocumentItem {
  id: string
  category: string
  title: string
  description: string
  required: boolean
  status: LoanDocumentStatus
}
