'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Mail, ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { resendConfirmationEmail } from '@/lib/supabase-auth'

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

export default function VerifyEmailPage() {
  const [email, setEmail] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setEmail(sessionStorage.getItem('signup_email') ?? '')
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const handleResend = async () => {
    if (!email) {
      toast.error('Email not found. Please sign up again.')
      return
    }
    setSending(true)
    try {
      await resendConfirmationEmail(email)
      toast.success('Confirmation email resent!')
      setCooldown(60)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to resend.')
    } finally {
      setSending(false)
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

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[var(--primary-strong)]">
              <Mail className="w-5 h-5" aria-hidden="true" />
              <span className="text-xs font-semibold">Email confirmation</span>
            </div>

            <h1
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Check your email
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              We&apos;ve sent a confirmation link to{' '}
              {email ? (
                <span className="font-semibold text-[var(--text-primary)]">{email}</span>
              ) : (
                'your email address'
              )}
              . Click the link to activate your account. You&apos;ll be taken directly to set your property preferences.
            </p>

            <p className="text-xs text-[var(--text-muted)]">
              Didn&apos;t get it? Check your spam folder. The link expires in 1 hour.
            </p>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleResend}
              disabled={sending || cooldown > 0}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Resending...
                </>
              ) : cooldown > 0 ? (
                <>
                  Resend available in <span className="font-mono">{cooldown}s</span>
                </>
              ) : (
                'Resend email'
              )}
            </button>

            <div className="pt-4 border-t border-[var(--border)]">
              <Link
                href="/auth/signup"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back to sign up
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
