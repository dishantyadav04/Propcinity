'use client'

import { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Loader2, AlertCircle, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { updateUserPhone } from '@/lib/supabase-auth'
import { sanitizePhoneInput } from '@/lib/phone'
import { safeInternalPath } from '@/lib/safe-redirect'

function PropcinityMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="currentColor" strokeWidth="2" />
      <path
        d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5"
        stroke="var(--primary)"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      <rect x="14.5" y="14.5" width="3" height="3" fill="var(--primary)" />
    </svg>
  )
}

function PhoneContent() {
  const router = useRouter()
  const params = useSearchParams()
  const next = safeInternalPath(params.get('next'), '/onboarding')

  const [phone, setPhone] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const isValid = /^[6-9]\d{9}$/.test(phone)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    if (!isValid) {
      const msg = 'Please enter a valid 10-digit Indian mobile number.'
      setErrorMessage(msg)
      toast.error(msg)
      return
    }
    setIsLoading(true)
    try {
      await updateUserPhone(phone)
      router.push(safeInternalPath(next, '/onboarding'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save phone number.'
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--background)] architectural-grid flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] shadow-[var(--shadow-md)] overflow-hidden">
        <div className="h-1 w-full bg-[var(--primary)]" aria-hidden="true" />
        <div className="p-6 sm:p-8 space-y-6">
          <Link
            href="/"
            aria-label="Propcinity home"
            className="inline-flex items-center gap-2 text-[var(--text-primary)]"
          >
            <PropcinityMark className="h-6 w-6 shrink-0" />
            <span
              className="text-lg font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Propcinity
            </span>
          </Link>

          <div className="space-y-2">
            <h1
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              One last step
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Add your mobile number so our advisors can coordinate when you request a consultation.
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/70 p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)] mt-0.5" aria-hidden="true" />
            <p>
              Your number is only shared with a builder when <span className="font-semibold text-[var(--text-primary)]">you</span> choose
              to enquire about a property. We never sell or market it.{' '}
              <Link href="/privacy-policy" className="text-[var(--primary-strong)] font-semibold underline">
                Privacy Policy
              </Link>
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-3.5 py-3 text-xs font-medium text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="phone-input" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Indian mobile number
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-medium text-[var(--text-secondary)]"
                >
                  +91
                </span>
                <input
                  id="phone-input"
                  name="phone"
                  autoComplete="tel-national"
                  value={phone}
                  onChange={e => {
                    setErrorMessage(null)
                    setPhone(sanitizePhoneInput(e.target.value))
                  }}
                  placeholder="10-digit mobile"
                  type="tel"
                  inputMode="numeric"
                  required
                  pattern="[0-9]{10}"
                  className="w-full pl-12 pr-3.5 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!isValid || isLoading}
              className="w-full py-3 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                'Continue'
              )}
            </button>

            <p className="text-xs text-center text-[var(--text-muted)]">
              By continuing you agree to our{' '}
              <Link href="/terms-and-conditions" className="underline hover:text-[var(--primary-strong)] transition-colors duration-150">
                Terms
              </Link>{' '}
              and{' '}
              <Link href="/privacy-policy" className="underline hover:text-[var(--primary-strong)] transition-colors duration-150">
                Privacy Policy
              </Link>
              .
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}

export default function PhonePage() {
  return <Suspense><PhoneContent /></Suspense>
}
