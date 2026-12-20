'use client'

import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Suspense } from 'react'

const ERROR_MESSAGES: Record<string, string> = {
  missing_auth_code: 'The sign-in link is incomplete. Please try again.',
  service_unavailable: 'Our service is temporarily unavailable. Try again in a moment.',
  session_failed: 'Could not establish a session. Please try again.',
  invalid_confirmation_link: 'This confirmation link is invalid or has expired.',
  access_denied: "You cancelled sign-in. No problem, try again when you're ready.",
  password_recovery_expired: 'Your password reset link has expired. Please request a new one.',
}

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

function ErrorContent() {
  const params = useSearchParams()
  const rawMessage = params.get('message') ?? 'unknown_error'
  const message = ERROR_MESSAGES[rawMessage] ?? decodeURIComponent(rawMessage)

  return (
    <div className="min-h-[100dvh] bg-[var(--background)] architectural-grid flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] shadow-[var(--shadow-md)] overflow-hidden">
        <div className="h-1 w-full bg-[var(--danger)]" aria-hidden="true" />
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
            <div className="flex items-center gap-2 text-[var(--danger)]">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              <span className="text-xs font-semibold">Authentication error</span>
            </div>

            <h1
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sign-in failed
            </h1>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {message}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/auth/signin"
              className="flex-1 text-center px-5 py-2.5 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150"
            >
              Try signing in again
            </Link>
            <Link
              href="/"
              className="flex-1 text-center px-5 py-2.5 border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[var(--surface-raised)] transition-colors duration-150"
            >
              Go home
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AuthErrorPage() {
  return (
    <Suspense>
      <ErrorContent />
    </Suspense>
  )
}
