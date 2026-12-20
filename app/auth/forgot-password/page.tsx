'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Mail, ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { resetPassword } from '@/lib/supabase-auth'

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

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setLoading(true)
    try {
      await resetPassword(email)
      setSent(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send reset email.'
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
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

          {sent ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--primary-strong)]">
                  <Mail className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-semibold">Reset link sent</span>
                </div>
                <h1
                  className="text-2xl font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Check your inbox
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  We sent a password reset link to <strong className="font-semibold text-[var(--text-primary)]">{email}</strong>.
                  The link expires in 1 hour.
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Didn&apos;t get it? Check your spam folder.
                </p>
              </div>

              <div className="pt-4 border-t border-[var(--border)]">
                <Link
                  href="/auth/signin"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Back to sign in
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <h1
                  className="text-2xl font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Reset your password
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  Enter the email address for your account and we will send a recovery link.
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
                  <label htmlFor="forgot-email" className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Email address
                  </label>
                  <input
                    id="forgot-email"
                    name="email"
                    autoComplete="email"
                    type="email"
                    required
                    value={email}
                    onChange={e => {
                      setErrorMessage(null)
                      setEmail(e.target.value)
                    }}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Sending...
                    </>
                  ) : (
                    'Send reset link'
                  )}
                </button>
              </form>

              <p className="text-center text-sm text-[var(--text-secondary)] pt-4 border-t border-[var(--border)]">
                Remembered it?{' '}
                <Link href="/auth/signin" className="text-[var(--primary-strong)] font-semibold hover:underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
