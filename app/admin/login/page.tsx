// app/admin/login/page.tsx
'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Loader2, ShieldCheck } from 'lucide-react'

type Step = 'password' | 'totp'

function LoginForm() {
  const searchParams = useSearchParams()
  const rawFrom = searchParams?.get('from') || '/admin'
  const from = rawFrom.startsWith('/') && !rawFrom.startsWith('//') ? rawFrom : '/admin'

  const [step, setStep] = useState<Step>('password')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const res = await fetch('/api/admin/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        step === 'password'
          ? { password }
          : { password, totpCode: totpCode.replace(/\s/g, '') }
      ),
    })

    const data = await res.json().catch(() => ({}))

    if (res.ok && data.success) {
      // Confirm the browser actually kept the cookie before navigating (prevents a redirect loop).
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
      // Password accepted — now ask for TOTP
      setStep('totp')
      setLoading(false)
      return
    }

    setError(data.error || 'Unable to verify credentials. Check your input and try again.')
    setLoading(false)
  }

  return (
    <div className="min-h-screen architectural-grid bg-[var(--background)] flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-7 shadow-[var(--shadow-md)] space-y-6">
        {/* Brand */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-7 w-7 shrink-0">
              <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="currentColor" strokeWidth="2" />
              <path
                d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5"
                stroke="var(--primary)"
                strokeWidth="2.2"
                strokeLinecap="square"
              />
              <rect x="14.5" y="14.5" width="3" height="3" fill="var(--primary)" />
            </svg>
            <span className="text-base font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              Propcinity
            </span>
          </div>
          <div>
            <h1
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Admin console
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {step === 'password'
                ? 'Enter your admin password to continue.'
                : 'Enter the 6-digit code from your authenticator app.'}
            </p>
          </div>
        </div>

        {/* Step indicator (only shown when TOTP step reached) */}
        {step === 'totp' && (
          <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
            <ShieldCheck className="h-4 w-4 text-[var(--primary-strong)] shrink-0" aria-hidden="true" />
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Password accepted. Two-factor verification required.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" suppressHydrationWarning>
          {step === 'password' ? (
            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Admin password
              </label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password"
                autoFocus
                suppressHydrationWarning
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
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
                onChange={e => setTotpCode(e.target.value.replace(/[^0-9 ]/g, ''))}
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
            disabled={step === 'password' ? !password || loading : totpCode.replace(/\s/g, '').length !== 6 || loading}
            className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {loading
              ? 'Verifying...'
              : step === 'password'
              ? 'Continue'
              : 'Verify and sign in'}
          </button>

          {step === 'totp' && (
            <button
              type="button"
              onClick={() => { setStep('password'); setTotpCode(''); setError('') }}
              className="w-full text-center text-xs font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
            >
              Back to password
            </button>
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
