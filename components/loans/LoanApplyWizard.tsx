'use client'

import { useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react'
import type { CreditBand, EmploymentType } from '@/lib/finance-engine'
import { formatINR, formatIndianNumber } from '@/lib/finance-calculations'
import { isValidIndianMobile, sanitizePhoneInput } from '@/lib/phone'
import {
  DEFAULT_LOAN_CONSENT_TEXT,
  DEFAULT_LOAN_CONSENT_VERSION,
  type LoanApplyFormValues,
  type LoanPurpose,
  type PropertyStage,
} from './aggregator-types'

export interface LoanApplyWizardProps {
  initialValues?: Partial<LoanApplyFormValues>
  selectedOfferSummary?: {
    bankName: string
    ratePct: number
    aprPct: number
    emi: number
    rateAsOf: string
  } | null
  consentVersion?: string
  consentText?: string
  requireOtp?: boolean
  loading?: boolean
  error?: string | null
  otpSending?: boolean
  otpVerifying?: boolean
  otpSent?: boolean
  otpVerified?: boolean
  otpError?: string | null
  submitting?: boolean
  onStepChange?: (step: number, values: LoanApplyFormValues) => void
  onSendOtp?: (phone: string) => Promise<void> | void
  onVerifyOtp?: (phone: string, code: string) => Promise<void> | void
  onSubmit?: (values: LoanApplyFormValues & { consentVersion: string }) => Promise<void> | void
}

const STEPS = [
  { id: 1, title: 'Loan need' },
  { id: 2, title: 'Property' },
  { id: 3, title: 'Income' },
  { id: 4, title: 'Contact & Consent' },
] as const

const PURPOSE_OPTIONS: { value: LoanPurpose; label: string }[] = [
  { value: 'home_purchase', label: 'New home purchase' },
  { value: 'balance_transfer', label: 'Balance transfer' },
  { value: 'construction', label: 'Self-construction' },
]

const PROPERTY_STAGE_OPTIONS: { value: PropertyStage; label: string }[] = [
  { value: 'under_construction', label: 'Under construction' },
  { value: 'ready_to_move', label: 'Ready to move' },
  { value: 'resale', label: 'Resale home' },
  { value: 'plot_construction', label: 'Plot + construction' },
]

const CREDIT_BAND_OPTIONS: { value: CreditBand; label: string }[] = [
  { value: 'excellent', label: '750+ (Excellent)' },
  { value: 'good', label: '700 - 749 (Good)' },
  { value: 'fair', label: '650 - 699 (Fair)' },
  { value: 'poor', label: 'Below 650' },
  { value: 'unknown', label: 'Not sure yet' },
]

const DEFAULT_VALUES: LoanApplyFormValues = {
  loanPurpose: 'home_purchase',
  loanAmount: 5_000_000,
  tenureYears: 20,
  propertyPrice: 6_500_000,
  propertyStage: 'under_construction',
  propertyCity: 'Pune',
  propertyIdentified: true,
  monthlyIncome: 150_000,
  coApplicantIncome: 0,
  existingEmis: 0,
  age: 32,
  employment: 'salaried',
  creditBand: 'good',
  fullName: '',
  phone: '',
  otpCode: '',
  consentAccepted: false,
}

export default function LoanApplyWizard({
  initialValues,
  selectedOfferSummary = null,
  consentVersion = DEFAULT_LOAN_CONSENT_VERSION,
  consentText = DEFAULT_LOAN_CONSENT_TEXT,
  requireOtp = false,
  loading = false,
  error = null,
  otpSending = false,
  otpVerifying = false,
  otpSent = false,
  otpVerified = false,
  otpError = null,
  submitting = false,
  onStepChange,
  onSendOtp,
  onVerifyOtp,
  onSubmit,
}: LoanApplyWizardProps) {
  const [step, setStep] = useState<number>(1)
  const [values, setValues] = useState<LoanApplyFormValues>(() => ({
    ...DEFAULT_VALUES,
    ...initialValues,
    // Consent must NEVER be pre-ticked by default
    consentAccepted: false,
  }))
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const updateField = <K extends keyof LoanApplyFormValues>(key: K, value: LoanApplyFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }))
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const validateStep = (targetStep: number): boolean => {
    const errs: Record<string, string> = {}
    if (targetStep === 1) {
      if (!(values.loanAmount >= 100_000)) {
        errs.loanAmount = 'Enter a loan amount of at least Rs 1,00,000.'
      }
      if (values.tenureYears < 1 || values.tenureYears > 40) {
        errs.tenureYears = 'Tenure must be between 1 and 40 years.'
      }
    } else if (targetStep === 2) {
      if (!(values.propertyPrice >= values.loanAmount)) {
        errs.propertyPrice = 'Property value must be equal to or greater than the requested loan amount.'
      }
      if (!values.propertyCity.trim()) {
        errs.propertyCity = 'Enter the property city.'
      }
    } else if (targetStep === 3) {
      if (!(values.monthlyIncome > 0)) {
        errs.monthlyIncome = 'Enter your monthly net income.'
      }
      if (values.age < 21 || values.age > 70) {
        errs.age = 'Applicant age must be between 21 and 70 years.'
      }
    } else if (targetStep === 4) {
      if (values.fullName.trim().length < 2) {
        errs.fullName = 'Enter your full name (at least 2 characters).'
      }
      if (!isValidIndianMobile(values.phone)) {
        errs.phone = 'Enter a valid 10-digit Indian mobile number.'
      }
      if (requireOtp && !otpVerified) {
        errs.otpCode = 'Verify your mobile number with OTP before submitting.'
      }
      if (!values.consentAccepted) {
        errs.consentAccepted = 'Please tick the consent box to proceed.'
      }
    }

    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const goNext = () => {
    if (!validateStep(step)) return
    const nextStep = Math.min(4, step + 1)
    setStep(nextStep)
    onStepChange?.(nextStep, values)
  }

  const goBack = () => {
    const prevStep = Math.max(1, step - 1)
    setStep(prevStep)
    onStepChange?.(prevStep, values)
  }

  const handleSendOtpClick = async () => {
    if (!isValidIndianMobile(values.phone)) {
      setFieldErrors((prev) => ({ ...prev, phone: 'Enter a valid 10-digit Indian mobile number.' }))
      return
    }
    await onSendOtp?.(values.phone)
  }

  const handleVerifyOtpClick = async () => {
    if (!/^\d{6}$/.test(values.otpCode.trim())) {
      setFieldErrors((prev) => ({ ...prev, otpCode: 'Enter the 6-digit OTP sent to your mobile.' }))
      return
    }
    await onVerifyOtp?.(values.phone, values.otpCode.trim())
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateStep(4)) return
    await onSubmit?.({ ...values, consentVersion })
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading application form"
        className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="shimmer h-6 w-1/3 rounded" />
        <div className="shimmer h-11 w-full rounded" />
        <div className="shimmer h-11 w-full rounded" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Stepper */}
      <nav aria-label="Application steps" className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((item) => {
            const isCurrent = step === item.id
            const isCompleted = step > item.id
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  disabled={item.id > step}
                  onClick={() => {
                    if (item.id < step) {
                      setStep(item.id)
                      onStepChange?.(item.id, values)
                    }
                  }}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex min-h-11 w-full flex-col items-start gap-1 rounded-[var(--radius-xs)] border px-2.5 py-2 text-left transition-colors sm:flex-row sm:items-center sm:gap-2 ${
                    isCurrent
                      ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                      : isCompleted
                        ? 'cursor-pointer border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
                        : 'cursor-not-allowed border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                      isCurrent
                        ? 'bg-[var(--primary-strong)] text-white'
                        : isCompleted
                          ? 'bg-[var(--success)] text-white'
                          : 'bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : item.id}
                  </span>
                  <span className="truncate text-[11px] font-semibold sm:text-xs">{item.title}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      {/* Selected offer summary if coming from Offer Results */}
      {selectedOfferSummary && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="font-bold text-[var(--text-primary)]">{selectedOfferSummary.bankName}</span>
            <span className="font-mono text-[var(--text-secondary)]">
              Rate {selectedOfferSummary.ratePct.toFixed(2)}%
            </span>
            <span className="font-mono font-semibold text-[var(--primary-strong)]">
              APR {selectedOfferSummary.aprPct.toFixed(2)}%
            </span>
            <span className="font-mono text-[var(--text-secondary)]">
              EMI {formatINR(selectedOfferSummary.emi)}/mo
            </span>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            Rate as of {selectedOfferSummary.rateAsOf}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-3.5 text-xs font-medium text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        noValidate
        className="space-y-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6"
      >
        {/* STEP 1: Loan Need */}
        {step === 1 && (
          <fieldset className="space-y-4">
            <legend
              className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              1. Loan requirement
            </legend>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">Loan purpose</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label="Loan purpose">
                {PURPOSE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={values.loanPurpose === opt.value}
                    onClick={() => updateField('loanPurpose', opt.value)}
                    className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors ${
                      values.loanPurpose === opt.value
                        ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wizard-loan-amount" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Requested loan amount (INR) *
                </label>
                <input
                  id="wizard-loan-amount"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(values.loanAmount)}
                  onChange={(e) =>
                    updateField('loanAmount', Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  aria-invalid={Boolean(fieldErrors.loanAmount)}
                  aria-describedby={fieldErrors.loanAmount ? 'wizard-loan-amount-err' : undefined}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  {values.loanAmount > 0 ? formatINR(values.loanAmount) : ''}
                </p>
                {fieldErrors.loanAmount && (
                  <p id="wizard-loan-amount-err" role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.loanAmount}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="wizard-tenure" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Preferred tenure (years) *
                </label>
                <select
                  id="wizard-tenure"
                  value={values.tenureYears}
                  onChange={(e) => updateField('tenureYears', Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.tenureYears)}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                >
                  {[5, 10, 15, 20, 25, 30].map((y) => (
                    <option key={y} value={y}>
                      {y} years
                    </option>
                  ))}
                </select>
                {fieldErrors.tenureYears && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.tenureYears}
                  </p>
                )}
              </div>
            </div>
          </fieldset>
        )}

        {/* STEP 2: Property */}
        {step === 2 && (
          <fieldset className="space-y-4">
            <legend
              className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              2. Property details
            </legend>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wizard-property-price" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Estimated property value (INR) *
                </label>
                <input
                  id="wizard-property-price"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(values.propertyPrice)}
                  onChange={(e) =>
                    updateField('propertyPrice', Math.min(500_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  aria-invalid={Boolean(fieldErrors.propertyPrice)}
                  aria-describedby={fieldErrors.propertyPrice ? 'wizard-property-price-err' : undefined}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  {values.propertyPrice > 0 ? formatINR(values.propertyPrice) : ''}
                </p>
                {fieldErrors.propertyPrice && (
                  <p id="wizard-property-price-err" role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.propertyPrice}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="wizard-property-city" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Property city *
                </label>
                <input
                  id="wizard-property-city"
                  type="text"
                  value={values.propertyCity}
                  onChange={(e) => updateField('propertyCity', e.target.value)}
                  placeholder="e.g. Pune"
                  aria-invalid={Boolean(fieldErrors.propertyCity)}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                />
                {fieldErrors.propertyCity && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.propertyCity}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">Property stage</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Property stage">
                {PROPERTY_STAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={values.propertyStage === opt.value}
                    onClick={() => updateField('propertyStage', opt.value)}
                    className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      values.propertyStage === opt.value
                        ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={values.propertyIdentified}
                onChange={(e) => updateField('propertyIdentified', e.target.checked)}
                className="h-5 w-5 rounded border-[var(--border-strong)] accent-[var(--primary-strong)]"
              />
              <span>I have already shortlisted or identified a property</span>
            </label>
          </fieldset>
        )}

        {/* STEP 3: Income & Eligibility */}
        {step === 3 && (
          <fieldset className="space-y-4">
            <legend
              className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              3. Income &amp; credit profile
            </legend>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-primary)]">Employment type</span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Employment type">
                {([
                  ['salaried', 'Salaried'],
                  ['self_employed', 'Self-employed'],
                ] as [EmploymentType, string][]).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={values.employment === val}
                    onClick={() => updateField('employment', val)}
                    className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors ${
                      values.employment === val
                        ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wizard-monthly-income" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Your monthly net income (INR) *
                </label>
                <input
                  id="wizard-monthly-income"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(values.monthlyIncome)}
                  onChange={(e) =>
                    updateField('monthlyIncome', Math.min(50_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  aria-invalid={Boolean(fieldErrors.monthlyIncome)}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
                {fieldErrors.monthlyIncome && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.monthlyIncome}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="wizard-coapp-income" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Co-applicant monthly income (optional)
                </label>
                <input
                  id="wizard-coapp-income"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(values.coApplicantIncome)}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('coApplicantIncome', Math.min(50_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="wizard-existing-emis" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Existing monthly EMIs (INR)
                </label>
                <input
                  id="wizard-existing-emis"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(values.existingEmis)}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('existingEmis', Math.min(20_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="wizard-age" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Applicant age (years) *
                </label>
                <input
                  id="wizard-age"
                  type="text"
                  inputMode="numeric"
                  value={values.age ? String(values.age) : ''}
                  onChange={(e) => updateField('age', Number(e.target.value.replace(/\D/g, '')) || 0)}
                  aria-invalid={Boolean(fieldErrors.age)}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
                {fieldErrors.age && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.age}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="wizard-credit-band" className="block text-xs font-semibold text-[var(--text-primary)]">
                Credit score band (self-reported, no bureau pull)
              </label>
              <select
                id="wizard-credit-band"
                value={values.creditBand}
                onChange={(e) => updateField('creditBand', e.target.value as CreditBand)}
                className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
              >
                {CREDIT_BAND_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
        )}

        {/* STEP 4: Contact & Consent */}
        {step === 4 && (
          <fieldset className="space-y-4">
            <legend
              className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              4. Contact details &amp; consent
            </legend>

            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
              We do not ask for Aadhaar or PAN numbers at this stage.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="wizard-full-name" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Full name *
                </label>
                <input
                  id="wizard-full-name"
                  type="text"
                  autoComplete="name"
                  value={values.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="As on your bank account"
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-sm text-[var(--text-primary)]"
                />
                {fieldErrors.fullName && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.fullName}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="wizard-phone" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Mobile number (+91) *
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="wizard-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    disabled={otpVerified}
                    value={values.phone}
                    onChange={(e) => updateField('phone', sanitizePhoneInput(e.target.value))}
                    placeholder="9876543210"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    className="min-h-11 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] disabled:opacity-60"
                  />
                  {requireOtp && onSendOtp && (
                    <button
                      type="button"
                      disabled={otpSending || otpVerified}
                      onClick={handleSendOtpClick}
                      className="min-h-11 shrink-0 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface-dark)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {otpSending ? 'Sending...' : otpVerified ? 'Verified' : otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  )}
                </div>
                {fieldErrors.phone && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>
            </div>

            {requireOtp && (otpSent || otpVerified) && (
              <div className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5">
                {otpVerified ? (
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--success)]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Mobile number verified via OTP.
                  </p>
                ) : (
                  <>
                    <label htmlFor="wizard-otp" className="block text-xs font-semibold text-[var(--text-primary)]">
                      Enter 6-digit SMS OTP *
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="wizard-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={values.otpCode}
                        onChange={(e) => updateField('otpCode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="min-h-11 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono text-sm tracking-widest text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        disabled={otpVerifying}
                        onClick={handleVerifyOtpClick}
                        className="min-h-11 shrink-0 cursor-pointer rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
                      >
                        {otpVerifying ? 'Verifying...' : 'Verify OTP'}
                      </button>
                    </div>
                  </>
                )}
                {(otpError || fieldErrors.otpCode) && (
                  <p role="alert" className="text-xs text-[var(--danger)]">
                    {otpError ?? fieldErrors.otpCode}
                  </p>
                )}
              </div>
            )}

            {/* Unticked consent checkbox with version */}
            <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                <input
                  id="wizard-consent"
                  type="checkbox"
                  checked={values.consentAccepted}
                  onChange={(e) => updateField('consentAccepted', e.target.checked)}
                  aria-invalid={Boolean(fieldErrors.consentAccepted)}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-[var(--border-strong)] accent-[var(--primary-strong)]"
                />
                <span>
                  {consentText}{' '}
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    (Consent v{consentVersion})
                  </span>
                </span>
              </label>
              {fieldErrors.consentAccepted && (
                <p role="alert" className="text-xs text-[var(--danger)]">
                  {fieldErrors.consentAccepted}
                </p>
              )}
            </div>
          </fieldset>
        )}

        {/* Navigation buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={goBack}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Step {step} of 4</span>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
            >
              <span>Continue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting || (requireOtp && !otpVerified) || !values.consentAccepted}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              <span>{submitting ? 'Submitting application...' : 'Submit application'}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
