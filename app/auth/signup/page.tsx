'use client'

import { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { signUpWithEmail, signInWithGoogle } from '@/lib/supabase-auth'
import { AUTH_SIGNIN_HREF } from '@/lib/auth-links'
import { sanitizePhoneInput } from '@/lib/phone'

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

function SignUpContent() {
  const router = useRouter()
  const params = useSearchParams()
  const next = params.get('next') ?? '/onboarding'

  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [oauthLoading, setOauthLoading] = useState<'google' | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const set = (field: keyof typeof form, value: string) => {
    setErrorMessage(null)
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    if (form.password.length < 8) {
      const msg = 'Password must be at least 8 characters.'
      setErrorMessage(msg)
      toast.error(msg)
      return
    }
    setIsLoading(true)
    try {
      await signUpWithEmail(form.email, form.password, {
        name: form.name,
        phone: form.phone,
      })
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('signup_email', form.email)
        if (next !== '/onboarding') {
          document.cookie = `signup_next=${encodeURIComponent(next)}; path=/auth/confirm; max-age=3600; SameSite=Lax`
        }
      }
      router.push('/auth/verify-email')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign up failed. Please try again.'
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogle = async () => {
    setErrorMessage(null)
    setOauthLoading('google')
    try {
      await signInWithGoogle(next)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.'
      setErrorMessage(msg)
      toast.error(msg)
      setOauthLoading(null)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--background)] architectural-grid flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-4xl mx-auto bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] shadow-[var(--shadow-md)] overflow-hidden lg:grid lg:grid-cols-12">
        {/* Architectural Editorial side panel */}
        <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[var(--surface-dark)] text-[var(--text-inverse)] p-10">
          <div className="space-y-8">
            <Link
              href="/"
              aria-label="Propcinity home"
              className="inline-flex items-center gap-2.5 text-[var(--text-inverse)]"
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
              <div className="h-0.5 w-10 bg-[var(--primary)]" aria-hidden="true" />
              <h2
                className="text-2xl font-bold leading-snug text-[var(--text-inverse)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Independent buyer research, without brokerage.
              </h2>
              <p className="text-sm text-[var(--text-inverse)]/75 leading-relaxed">
                Set your criteria once to rank verified projects by fit, compare floor plans and RERA filings, and enquire only when ready.
              </p>
            </div>
          </div>

          <dl className="space-y-4 border-t border-white/15 pt-6 text-xs">
            <div>
              <dt className="font-semibold text-[var(--text-inverse)]">Zero buyer brokerage</dt>
              <dd className="text-[var(--text-inverse)]/70 mt-0.5">
                Free for homebuyers from shortlist to negotiation.
              </dd>
            </div>
            <div className="border-t border-white/10 pt-4">
              <dt className="font-semibold text-[var(--text-inverse)]">RERA-first records</dt>
              <dd className="text-[var(--text-inverse)]/70 mt-0.5">
                Registration numbers, possession timelines, and carpet area upfront.
              </dd>
            </div>
            <div className="border-t border-white/10 pt-4">
              <dt className="font-semibold text-[var(--text-inverse)]">No unsolicited calls</dt>
              <dd className="text-[var(--text-inverse)]/70 mt-0.5">
                Builders only receive your contact details after an explicit enquiry.
              </dd>
            </div>
          </dl>
        </aside>

        {/* Form column */}
        <div className="lg:col-span-7 p-6 sm:p-10">
          <div className="max-w-sm mx-auto space-y-5">
            <div className="space-y-1.5">
              <Link
                href="/"
                aria-label="Propcinity home"
                className="inline-flex items-center gap-2 text-[var(--text-primary)] lg:hidden mb-2"
              >
                <PropcinityMark className="h-6 w-6 shrink-0" />
                <span
                  className="text-lg font-bold tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Propcinity
                </span>
              </Link>
              <h1
                className="text-2xl font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Create your account
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Save preferences, compare projects, and sync across devices.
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

            <div>
              <button
                type="button"
                onClick={handleGoogle}
                disabled={!!oauthLoading || isLoading}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius-sm)] hover:border-[var(--text-primary)] hover:bg-[var(--surface-raised)]/60 transition-colors duration-150 font-semibold text-sm text-[var(--text-primary)] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {oauthLoading === 'google' ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                )}
                {oauthLoading === 'google' ? 'Redirecting...' : 'Continue with Google'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-[var(--border)]" />
              <span className="text-xs font-medium text-[var(--text-muted)]">or sign up with email</span>
              <div className="flex-1 h-px bg-[var(--border)]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="signup-name" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Full name
                </label>
                <input
                  id="signup-name"
                  name="name"
                  autoComplete="name"
                  value={form.name}
                  onChange={e => set('name', e.target.value)}
                  placeholder="Your full name"
                  required
                  minLength={2}
                  className="w-full px-3.5 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="signup-phone" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Mobile number
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-medium text-[var(--text-secondary)]"
                  >
                    +91
                  </span>
                  <input
                    id="signup-phone"
                    name="phone"
                    autoComplete="tel-national"
                    value={form.phone}
                    onChange={e => set('phone', sanitizePhoneInput(e.target.value))}
                    placeholder="10-digit mobile"
                    type="tel"
                    inputMode="numeric"
                    required
                    pattern="[0-9]{10}"
                    className="w-full pl-12 pr-3.5 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] font-mono text-sm text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="signup-email" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Email address
                </label>
                <input
                  id="signup-email"
                  name="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={e => set('email', e.target.value)}
                  placeholder="name@example.com"
                  type="email"
                  required
                  className="w-full px-3.5 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="signup-password" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    name="password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={e => set('password', e.target.value)}
                    placeholder="At least 8 characters"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    className="w-full pl-3.5 pr-11 py-2.5 bg-[var(--background)]/70 border border-[var(--border-strong)] rounded-[var(--radius-sm)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:bg-[var(--surface)] focus:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(s => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors duration-150"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || !!oauthLoading}
                className="w-full py-3 bg-[var(--primary-strong)] text-white font-semibold rounded-[var(--radius-sm)] text-sm hover:bg-[#AD2E00] transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Creating account...
                  </>
                ) : (
                  'Create Account'
                )}
              </button>
            </form>

            <div className="space-y-3 pt-2 border-t border-[var(--border)]">
              <p className="text-center text-sm text-[var(--text-secondary)]">
                Already have an account?{' '}
                <Link
                  href={next === '/onboarding' ? AUTH_SIGNIN_HREF : `${AUTH_SIGNIN_HREF}?next=${encodeURIComponent(next)}`}
                  className="text-[var(--primary-strong)] font-semibold hover:underline"
                >
                  Sign in
                </Link>
              </p>

              <p className="text-center text-xs text-[var(--text-muted)]">
                By signing up you agree to our{' '}
                <Link href="/terms-and-conditions" className="underline hover:text-[var(--primary-strong)] transition-colors duration-150">
                  Terms
                </Link>{' '}
                and{' '}
                <Link href="/privacy-policy" className="underline hover:text-[var(--primary-strong)] transition-colors duration-150">
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function SignUpPage() {
  return <Suspense><SignUpContent /></Suspense>
}
