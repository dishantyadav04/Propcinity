// app/admin/login/page.tsx
'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Loader2, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'

type Step = 'credentials' | 'totp'
type LoginMode = 'account' | 'break_glass'

function LoginForm() {
  const searchParams = useSearchParams()
  const rawFrom = searchParams?.get('from') || '/'
  const from = rawFrom.startsWith('/') && !rawFrom.startsWith('//') ? rawFrom : '/'

  const [mode, setMode] = useState<LoginMode>('account')
  const [step, setStep] = useState<Step>('credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const payload: Record<string, string> = { password }
    if (mode === 'account' && email.trim()) {
      payload.email = email.trim().toLowerCase()
    }
    if (step === 'totp') {
      if (mode === 'account' && useRecovery) {
        payload.recoveryCode = recoveryCode.trim()
      } else {
        payload.totpCode = totpCode.replace(/\s/g, '')
      }
    }

    const res = await fetch('/api/admin/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = await res.json().catch(() => ({}))

    if (res.ok && data.success) {
      const check = await fetch('/api/admin/counts', { credentials: 'include', cache: 'no-store' }).catch(() => null)
      if (check?.ok) {
        window.location.assign(from)
        return
      }
      setError('Signed in, but this browser blocked the session cookie. Turn off private mode / cross-site tracking prevention or try another browser.')
      setLoading(false)
      return
    }

    if (res.ok && data.requireTotp) {
      setStep('totp')
      setLoading(false)
      return
    }

    setError(data.error || 'Unable to verify credentials. Check your input and try again.')
    setLoading(false)
  }

  const canSubmit =
    !loading &&
    (step === 'credentials'
      ? Boolean(password) && (mode === 'break_glass' || Boolean(email.trim()))
      : useRecovery && mode === 'account'
        ? recoveryCode.trim().length >= 8
        : totpCode.replace(/\s/g, '').length === 6)

  return (
    <div className="min-h-screen architectural-grid bg-[var(--background)] flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-7 shadow-[var(--shadow-md)] space-y-6">
        <div className="space-y-3">
          <div className="flex items-center">
            <BrandLogo className="h-[22px]" priority />
          </div>
          <div>
            <h1
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Admin console
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {step === 'credentials'
                ? mode === 'account'
                  ? 'Sign in with your admin email and password.'
                  : 'Enter the break-glass master password to continue.'
                : useRecovery && mode === 'account'
                  ? 'Enter one of your single-use recovery codes.'
                  : 'Enter the 6-digit code from your authenticator app.'}
            </p>
          </div>
        </div>

        {step === 'totp' && (
          <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
            <ShieldCheck className="h-4 w-4 text-[var(--primary-strong)] shrink-0" aria-hidden="true" />
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Credentials accepted. Two-factor verification required.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" suppressHydrationWarning>
          {step === 'credentials' ? (
            <>
              {mode === 'account' && (
                <div className="space-y-1.5">
                  <label htmlFor="admin-email" className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Work email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@propcinity.in"
                    autoFocus
                    suppressHydrationWarning
                    className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  {mode === 'account' ? 'Password' : 'Master password'}
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoFocus={mode === 'break_glass'}
                  suppressHydrationWarning
                  className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </div>
            </>
          ) : mode === 'account' && useRecovery ? (
            <div className="space-y-1.5">
              <label htmlFor="admin-recovery" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Recovery code
              </label>
              <input
                id="admin-recovery"
                type="text"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                autoFocus
                suppressHydrationWarning
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.2em] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="admin-totp" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Authenticator code
              </label>
              <input
                id="admin-totp"
                type="text"
                inputMode="numeric"
                pattern="[0-9 ]*"
                maxLength={7}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9 ]/g, ''))}
                placeholder="000 000"
                autoFocus
                suppressHydrationWarning
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center font-mono text-2xl tracking-[0.3em] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm font-medium text-[var(--danger)]">{error}</p>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {loading
              ? 'Verifying...'
              : step === 'credentials'
                ? 'Continue'
                : 'Verify and sign in'}
          </button>

          {step === 'credentials' ? (
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'account' ? 'break_glass' : 'account')
                setError('')
              }}
              className="w-full text-center text-xs font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
            >
              {mode === 'account'
                ? 'Use break-glass master password'
                : 'Sign in with individual admin account'}
            </button>
          ) : (
            <div className="space-y-2">
              {mode === 'account' && (
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery(!useRecovery)
                    setError('')
                  }}
                  className="w-full text-center text-xs font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)]"
                >
                  {useRecovery ? 'Use 6-digit authenticator code' : 'Use a recovery code instead'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setStep('credentials')
                  setTotpCode('')
                  setRecoveryCode('')
                  setUseRecovery(false)
                  setError('')
                }}
                className="w-full text-center text-xs font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
              >
                Back to sign in
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
