'use client'

import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Suspense } from 'react'
import { BrandLogo } from '@/components/brand/BrandLogo'

const ERROR_MESSAGES: Record<string, string> = {
  missing_auth_code: 'The sign-in link is incomplete. Please try again.',
  service_unavailable: 'Our service is temporarily unavailable. Try again in a moment.',
  session_failed: 'Could not establish a session. Please try again.',
  invalid_confirmation_link: 'This confirmation link is invalid or has expired.',
  access_denied: "You cancelled sign-in. No problem, try again when you're ready.",
  password_recovery_expired: 'Your password reset link has expired. Please request a new one.',
}

const DEFAULT_ERROR_MESSAGE = 'Something went wrong during sign-in. Please try again.'

function ErrorContent() {
  const params = useSearchParams()
  const rawMessage = params.get('message') ?? 'unknown_error'
  const message = ERROR_MESSAGES[rawMessage] ?? DEFAULT_ERROR_MESSAGE

  return (
    <div className="min-h-[100dvh] bg-[var(--background)] architectural-grid flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] shadow-[var(--shadow-md)] overflow-hidden">
        <div className="h-1 w-full bg-[var(--danger)]" aria-hidden="true" />
        <div className="p-6 sm:p-8 space-y-6">
          <Link
            href="/"
            aria-label="Propcinity home"
            className="inline-flex items-center"
          >
            <BrandLogo className="h-5" priority />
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
