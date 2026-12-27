'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ClipboardList, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import LoanApplyWizard from '@/components/loans/LoanApplyWizard'
import LoanOfferResults from '@/components/loans/LoanOfferResults'
import LoanOfferCompare from '@/components/loans/LoanOfferCompare'
import {
  DEFAULT_LOAN_CONSENT_VERSION,
  type LoanApplicationRecord,
  type LoanApplyFormValues,
  type MatchedLoanOffer,
  type UnmatchedLender,
} from '@/components/loans/aggregator-types'

interface LoanApplyClientProps {
  initialLoanAmount?: number
  initialMonthlyIncome?: number
}

export default function LoanApplyClient({
  initialLoanAmount,
  initialMonthlyIncome,
}: LoanApplyClientProps) {
  const { finance } = useFinanceProfile()

  const [matched, setMatched] = useState<MatchedLoanOffer[]>([])
  const [unmatched, setUnmatched] = useState<UnmatchedLender[]>([])
  const [matching, setMatching] = useState(true)
  const [matchError, setMatchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)

  const [compareIds, setCompareIds] = useState<string[]>([])
  const [selectedOffer, setSelectedOffer] = useState<MatchedLoanOffer | null>(null)

  const [otpSending, setOtpSending] = useState(false)
  const [otpVerifying, setOtpVerifying] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [otpVerified, setOtpVerified] = useState(false)
  const [otpError, setOtpError] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedApp, setSubmittedApp] = useState<LoanApplicationRecord | null>(null)
  const [submittedRef, setSubmittedRef] = useState<string | null>(null)
  const [submittedAsGuest, setSubmittedAsGuest] = useState(false)

  const lastProfileRef = useRef<LoanApplyFormValues | null>(null)
  const wizardSectionRef = useRef<HTMLDivElement>(null)

  const initialValues = useMemo<Partial<LoanApplyFormValues>>(
    () => ({
      loanAmount: initialLoanAmount && initialLoanAmount >= 100_000 ? initialLoanAmount : 5_000_000,
      propertyPrice:
        initialLoanAmount && initialLoanAmount >= 100_000
          ? Math.round(initialLoanAmount * 1.35)
          : 6_500_000,
      tenureYears: finance.tenureYears || 20,
      monthlyIncome:
        initialMonthlyIncome && initialMonthlyIncome > 0
          ? initialMonthlyIncome
          : finance.monthlyIncome > 0
            ? finance.monthlyIncome
            : 150_000,
      coApplicantIncome: finance.coApplicantIncome ?? 0,
      existingEmis: finance.existingEmis ?? 0,
      age: finance.age >= 21 ? finance.age : 32,
      employment: finance.employment,
      creditBand: finance.creditBand === 'unknown' ? 'good' : finance.creditBand,
    }),
    [initialLoanAmount, initialMonthlyIncome, finance],
  )

  const fetchMatchResults = useCallback(async (values: {
    loanAmount: number
    propertyPrice: number
    tenureYears: number
    monthlyIncome: number
    coApplicantIncome: number
    existingEmis: number
    age: number
    employment: 'salaried' | 'self_employed'
    creditBand: 'excellent' | 'good' | 'fair' | 'poor' | 'unknown'
  }) => {
    const res = await fetch('/api/loans/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Math.round(values.loanAmount),
        propertyPrice: Math.round(values.propertyPrice),
        tenureYears: Math.round(values.tenureYears),
        monthlyIncome: Math.round(values.monthlyIncome),
        coApplicantIncome: Math.round(values.coApplicantIncome || 0),
        existingEmis: Math.round(values.existingEmis || 0),
        age: Math.round(values.age),
        employment: values.employment,
        creditBand: values.creditBand,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : 'Could not fetch matching offers')
    }
    return {
      matched: Array.isArray(data.matched) ? (data.matched as MatchedLoanOffer[]) : [],
      unmatched: Array.isArray(data.unmatched) ? (data.unmatched as UnmatchedLender[]) : [],
    }
  }, [])

  const applyMatchResults = useCallback((nextMatched: MatchedLoanOffer[], nextUnmatched: UnmatchedLender[]) => {
    setMatched(nextMatched)
    setUnmatched(nextUnmatched)
    setHasSearched(true)
    setSelectedOffer((prev) => {
      if (prev && nextMatched.some((o) => o.productId === prev.productId)) {
        return nextMatched.find((o) => o.productId === prev.productId) ?? null
      }
      return nextMatched[0] ?? null
    })
    setCompareIds((prev) => prev.filter((id) => nextMatched.some((o) => o.productId === id)))
  }, [])

  const runMatch = useCallback(async (values: {
    loanAmount: number
    propertyPrice: number
    tenureYears: number
    monthlyIncome: number
    coApplicantIncome: number
    existingEmis: number
    age: number
    employment: 'salaried' | 'self_employed'
    creditBand: 'excellent' | 'good' | 'fair' | 'poor' | 'unknown'
  }) => {
    setMatching(true)
    setMatchError(null)
    try {
      const result = await fetchMatchResults(values)
      applyMatchResults(result.matched, result.unmatched)
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Unable to check offers right now.')
    } finally {
      setMatching(false)
    }
  }, [fetchMatchResults, applyMatchResults])

  // Run an initial server match on mount so visitors see live DB offers sorted by APR right away
  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const result = await fetchMatchResults({
          loanAmount: initialValues.loanAmount ?? 5_000_000,
          propertyPrice: initialValues.propertyPrice ?? 6_500_000,
          tenureYears: initialValues.tenureYears ?? 20,
          monthlyIncome: initialValues.monthlyIncome ?? 150_000,
          coApplicantIncome: initialValues.coApplicantIncome ?? 0,
          existingEmis: initialValues.existingEmis ?? 0,
          age: initialValues.age ?? 32,
          employment: initialValues.employment ?? 'salaried',
          creditBand: initialValues.creditBand ?? 'good',
        })
        if (!active) return
        applyMatchResults(result.matched, result.unmatched)
        setMatchError(null)
      } catch (err) {
        if (!active) return
        setMatchError(err instanceof Error ? err.message : 'Unable to check offers right now.')
      } finally {
        if (active) setMatching(false)
      }
    })()
    return () => {
      active = false
    }
    // Run once on initial mount with initialValues snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleStepChange = (step: number, values: LoanApplyFormValues) => {
    lastProfileRef.current = values
    // Refresh live offers from the server whenever borrower moves past income step
    if (step === 4) {
      void runMatch(values)
    }
  }

  const handleSendOtp = async (phone: string) => {
    setOtpSending(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/loans/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Could not send OTP')
      }
      setOtpSent(true)
      toast.success('OTP sent via SMS')
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Could not send OTP')
    } finally {
      setOtpSending(false)
    }
  }

  const handleVerifyOtp = async (phone: string, code: string) => {
    setOtpVerifying(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/loans/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, token: code }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Invalid OTP')
      }
      setOtpVerified(true)
      toast.success('Mobile number verified')
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired OTP')
    } finally {
      setOtpVerifying(false)
    }
  }

  const handleToggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId)
      if (prev.length >= 3) return prev
      return [...prev, productId]
    })
  }

  const handleSelectOffer = (offer: MatchedLoanOffer) => {
    setSelectedOffer(offer)
    setSubmitError(null)
    wizardSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    toast.success(`Selected ${offer.bankName} (${offer.aprPct.toFixed(2)}% APR)`)
  }

  const handleSubmit = async (values: LoanApplyFormValues & { consentVersion: string }) => {
    if (!selectedOffer) {
      setSubmitError('Select a matching lender offer before submitting your application.')
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch('/api/loans/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedOffer.productId,
          name: values.fullName.trim(),
          phone: values.phone,
          amount: Math.round(values.loanAmount),
          propertyPrice: Math.round(values.propertyPrice),
          tenureYears: Math.round(values.tenureYears),
          monthlyIncome: Math.round(values.monthlyIncome),
          coApplicantIncome: Math.round(values.coApplicantIncome || 0),
          existingEmis: Math.round(values.existingEmis || 0),
          age: Math.round(values.age),
          employment: values.employment,
          creditBand: values.creditBand,
          loanPurpose: values.loanPurpose,
          propertyStage: values.propertyStage,
          propertyCity: values.propertyCity.trim() || 'Pune',
          consentAccepted: true,
          consentVersion: values.consentVersion || DEFAULT_LOAN_CONSENT_VERSION,
          website: '',
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Could not submit application')
      }
      const app = data.application as LoanApplicationRecord
      setSubmittedApp(app)
      setSubmittedRef(
        typeof data.referenceNumber === 'string'
          ? data.referenceNumber
          : `LN-${app.id.slice(0, 8).toUpperCase()}`,
      )
      setSubmittedAsGuest(Boolean(data.isGuest))
      toast.success('Loan application submitted')
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit application')
    } finally {
      setSubmitting(false)
    }
  }

  const comparedOffers = useMemo(
    () => matched.filter((offer) => compareIds.includes(offer.productId)),
    [matched, compareIds],
  )

  if (submittedApp) {
    return (
      <section
        aria-labelledby="app-submitted-heading"
        className="mx-auto max-w-2xl space-y-5 rounded-[var(--radius-lg)] border border-[var(--success)]/40 bg-[var(--surface)] p-6 text-center sm:p-8"
      >
        <CheckCircle2 className="mx-auto h-12 w-12 text-[var(--success)]" aria-hidden="true" />
        <div className="space-y-1.5">
          <h2
            id="app-submitted-heading"
            className="text-xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Application submitted
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Your home loan request with <strong>{submittedApp.bankName}</strong> has been recorded with your explicit consent.
          </p>
          <div className="mx-auto inline-flex flex-col items-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--background)] px-5 py-3">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Reference number
            </span>
            <span className="mt-0.5 font-mono text-lg font-bold text-[var(--primary-strong)]">
              {submittedRef ?? `LN-${submittedApp.id.slice(0, 8).toUpperCase()}`}
            </span>
          </div>
          {submittedAsGuest && (
            <p className="text-xs text-[var(--text-muted)]">
              Save this reference number for your records. Sign in before applying in future to track live status online.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {!submittedAsGuest && (
            <Link
              href="/loans/applications"
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              Track application status
            </Link>
          )}
          <button
            type="button"
            onClick={() => setSubmittedApp(null)}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            Back to offers
          </button>
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      {/* Four-step wizard */}
      <div ref={wizardSectionRef} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Step-by-step application
          </h2>
          <button
            type="button"
            disabled={matching}
            onClick={() => {
              const current = lastProfileRef.current
              void runMatch(
                current ?? {
                  loanAmount: initialValues.loanAmount ?? 5_000_000,
                  propertyPrice: initialValues.propertyPrice ?? 6_500_000,
                  tenureYears: initialValues.tenureYears ?? 20,
                  monthlyIncome: initialValues.monthlyIncome ?? 150_000,
                  coApplicantIncome: initialValues.coApplicantIncome ?? 0,
                  existingEmis: initialValues.existingEmis ?? 0,
                  age: initialValues.age ?? 32,
                  employment: initialValues.employment ?? 'salaried',
                  creditBand: initialValues.creditBand ?? 'good',
                },
              )
            }}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            {matching ? 'Checking offers...' : 'Refresh offers'}
          </button>
        </div>

        <LoanApplyWizard
          initialValues={initialValues}
          requireOtp={false}
          selectedOfferSummary={
            selectedOffer
              ? {
                  bankName: selectedOffer.bankName,
                  ratePct: selectedOffer.ratePct,
                  aprPct: selectedOffer.aprPct,
                  emi: selectedOffer.emi,
                  rateAsOf: selectedOffer.rateAsOf,
                }
              : null
          }
          error={submitError}
          otpSending={otpSending}
          otpVerifying={otpVerifying}
          otpSent={otpSent}
          otpVerified={otpVerified}
          otpError={otpError}
          submitting={submitting}
          onStepChange={handleStepChange}
          onSendOtp={handleSendOtp}
          onVerifyOtp={handleVerifyOtp}
          onSubmit={handleSubmit}
        />
      </div>

      {/* Side-by-side comparison tray (shown when 2-3 offers selected) */}
      {comparedOffers.length >= 2 && (
        <LoanOfferCompare
          offers={comparedOffers}
          onRemove={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
          onClear={() => setCompareIds([])}
          onSelectOffer={handleSelectOffer}
        />
      )}

      {/* Server-matched offers & unmatched lenders */}
      <section aria-labelledby="matched-offers-heading" className="space-y-3">
        <h2
          id="matched-offers-heading"
          className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Matching lender offers
        </h2>
        <LoanOfferResults
          offers={matched}
          unmatched={unmatched}
          loading={matching}
          error={matchError}
          hasSearched={hasSearched}
          selectedCompareIds={compareIds}
          onToggleCompare={handleToggleCompare}
          onSelectOffer={handleSelectOffer}
          onRetry={() => {
            const current = lastProfileRef.current
            if (current) void runMatch(current)
          }}
          onAdjustInputs={() => {
            wizardSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        />
      </section>
    </div>
  )
}
