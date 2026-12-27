'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { isValidIndianMobile, sanitizePhoneInput } from '@/lib/phone'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import LoanApplicationTracker from '@/components/loans/LoanApplicationTracker'
import LoanDocumentChecklist from '@/components/loans/LoanDocumentChecklist'
import type { LoanApplicationRecord, LoanDocumentItem } from '@/components/loans/aggregator-types'

const BASE_DOC_ITEMS: Omit<LoanDocumentItem, 'status'>[] = [
  {
    id: 'kyc_id_address',
    category: 'Identity & Address',
    title: 'Government photo ID & current address proof',
    description: 'Keep a valid identity and address proof ready to share directly with the lender (do not type Aadhaar or PAN numbers here).',
    required: true,
  },
  {
    id: 'income_slips_itr',
    category: 'Income & Banking',
    title: 'Latest 3 months salary slips / 2-3 years ITR',
    description: 'Salaried applicants: 3 months slips + Form 16. Self-employed: 3 years ITR with financials.',
    required: true,
  },
  {
    id: 'bank_statements_6m',
    category: 'Income & Banking',
    title: 'Last 6 months primary bank statements',
    description: 'PDF statements showing salary credits or business inflows and existing EMI debits.',
    required: true,
  },
  {
    id: 'property_agreement_rera',
    category: 'Property & Legal',
    title: 'Allotment letter / Agreement to Sale & RERA number',
    description: 'Builder allotment letter, payment schedule, and MahaRERA registration details for legal & technical valuation.',
    required: true,
  },
  {
    id: 'existing_loan_soa',
    category: 'Obligations (if applicable)',
    title: 'Existing loan statements (if any active EMIs)',
    description: 'Helps the lender confirm accurate FOIR eligibility during underwriting.',
    required: false,
  },
]

export default function LoanApplicationsClient() {
  const [applications, setApplications] = useState<LoanApplicationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [unauthenticated, setUnauthenticated] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [phone, setPhone] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpBusy, setOtpBusy] = useState(false)
  const [otpError, setOtpError] = useState<string | null>(null)

  const [readyDocIds, setReadyDocIds] = useState<string[]>([])

  const loadApplications = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/loans/applications', { cache: 'no-store' })
      if (res.status === 401) {
        setUnauthenticated(true)
        setApplications([])
        return
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Failed to load applications')
      }
      setUnauthenticated(false)
      setApplications(Array.isArray(data.applications) ? (data.applications as LoanApplicationRecord[]) : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your applications')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const saved = storage.get<string[]>(STORAGE_KEYS.LOAN_DOCS_CHECKED, [])
    if (Array.isArray(saved)) setReadyDocIds(saved)
    void loadApplications()
  }, [loadApplications])

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidIndianMobile(phone)) {
      setOtpError('Enter a valid 10-digit Indian mobile number.')
      return
    }
    setOtpBusy(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/loans/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not send OTP')
      setOtpSent(true)
      toast.success('OTP sent via SMS')
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Could not send OTP')
    } finally {
      setOtpBusy(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(otpCode)) {
      setOtpError('Enter the 6-digit OTP.')
      return
    }
    setOtpBusy(true)
    setOtpError(null)
    try {
      const res = await fetch('/api/loans/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, token: otpCode }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Invalid OTP')
      toast.success('Signed in')
      await loadApplications()
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired OTP')
    } finally {
      setOtpBusy(false)
    }
  }

  const handleToggleReady = (id: string) => {
    setReadyDocIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      storage.set(STORAGE_KEYS.LOAN_DOCS_CHECKED, next)
      return next
    })
  }

  const docItems: LoanDocumentItem[] = BASE_DOC_ITEMS.map((item) => ({
    ...item,
    status: readyDocIds.includes(item.id) ? 'ready' : 'not_started',
  }))

  return (
    <div className="space-y-8">
      {unauthenticated && !loading ? (
        <section
          aria-labelledby="tracker-otp-heading"
          className="mx-auto max-w-md space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2
              id="tracker-otp-heading"
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Verify mobile to view your applications
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Only the verified owner of an application can view its status and timeline.
            </p>
          </div>

          {otpError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-xs)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-3 text-xs text-[var(--danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{otpError}</span>
            </div>
          )}

          <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="tracker-phone" className="block text-xs font-semibold text-[var(--text-primary)]">
                Mobile number (+91)
              </label>
              <input
                id="tracker-phone"
                type="tel"
                inputMode="numeric"
                value={phone}
                disabled={otpSent}
                onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                placeholder="9876543210"
                className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] disabled:opacity-60"
              />
            </div>

            {otpSent && (
              <div className="space-y-1">
                <label htmlFor="tracker-otp" className="block text-xs font-semibold text-[var(--text-primary)]">
                  6-digit SMS OTP
                </label>
                <input
                  id="tracker-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 font-mono text-sm tracking-widest text-[var(--text-primary)]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={otpBusy}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              {otpBusy && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              <span>{otpSent ? 'Verify & view applications' : 'Send SMS OTP'}</span>
            </button>
          </form>

          <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
            Protected by Supabase Phone Auth.
          </p>
        </section>
      ) : (
        <LoanApplicationTracker
          applications={applications}
          loading={loading}
          error={error}
          onRetry={loadApplications}
        />
      )}

      <LoanDocumentChecklist
        items={docItems}
        uploadsEnabled={false}
        onToggleReady={handleToggleReady}
      />
    </div>
  )
}
