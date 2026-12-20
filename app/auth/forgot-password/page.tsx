'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Mail, ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { resetPassword } from '@/lib/supabase-auth'
import { BrandLogo } from '@/components/brand/BrandLogo'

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
            className="inline-flex items-center"
          >
            <BrandLogo className="h-5" priority />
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
