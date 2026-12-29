'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { safeInternalPath } from '@/lib/safe-redirect'

type Step = 'credentials' | 'totp'

function AgentLoginForm() {
  const searchParams = useSearchParams()
  const safeFrom = searchParams?.get('from')
    ? safeInternalPath(searchParams.get('from'), '')
    : ''

  const [step, setStep] = useState<Step>('credentials')
  const [agentName, setAgentName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/agent/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        setError(data.error || 'Unable to verify credentials.')
        setLoading(false)
        return
      }

      if (data.requireTotp) {
        setAgentName(typeof data.agentName === 'string' ? data.agentName : '')
        setPassword('')
        setStep('totp')
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/agent/auth/verify-totp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(
          useRecovery
            ? { recoveryCode: recoveryCode.trim() }
            : { totpCode: totpCode.replace(/\s+/g, '') },
        ),
      })
      const data = await res.json().catch(() => ({}))

      if (!res.ok || !data.success) {
        setError(data.error || 'Verification failed.')
        setLoading(false)
        return
      }

      const destination = safeFrom || data.redirectTo || '/'
      window.location.assign(destination)
    } catch {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="architectural-grid flex min-h-screen items-center justify-center bg-[var(--background)] px-6 py-12">
      <div className="w-full max-w-sm space-y-6 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-7 shadow-[var(--shadow-md)]">
        <div className="space-y-3">
          <div className="flex items-center">
            <BrandLogo className="h-[22px]" priority />
          </div>
          <div>
            <h1
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Agent Portal
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {step === 'credentials'
                ? 'Sign in with your invited agent email and password.'
                : useRecovery
                  ? 'Enter one of your single-use backup recovery codes.'
                  : 'Enter the 6-digit code from your authenticator app.'}
            </p>
          </div>
        </div>

        {step === 'totp' && (
          <div className="flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              {agentName ? `Welcome back, ${agentName}. ` : ''}
              Two-factor verification is required.
            </p>
          </div>
        )}

        {step === 'credentials' ? (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="agent-email" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Work email
              </label>
              <input
                id="agent-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@propcinity.in"
                autoFocus
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="agent-password" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Password
              </label>
              <input
                id="agent-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-[var(--danger)]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!email.trim() || !password || loading}
              className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? 'Checking...' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleTotpSubmit} className="space-y-4">
            {useRecovery ? (
              <div className="space-y-1.5">
                <label htmlFor="agent-recovery" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Backup recovery code
                </label>
                <input
                  id="agent-recovery"
                  type="text"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                  placeholder="XXXX-XXXX"
                  autoFocus
                  className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.2em] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="agent-totp" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Authenticator code
                </label>
                <input
                  id="agent-totp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9 ]*"
                  maxLength={7}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9 ]/g, ''))}
                  placeholder="000 000"
                  autoFocus
                  className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center font-mono text-2xl tracking-[0.3em] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm font-medium text-[var(--danger)]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={
                loading ||
                (useRecovery
                  ? recoveryCode.trim().length < 8
                  : totpCode.replace(/\s+/g, '').length !== 6)
              }
              className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? 'Verifying...' : 'Verify and sign in'}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setUseRecovery((v) => !v)
                  setError('')
                }}
                className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--primary-strong)]"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                {useRecovery ? 'Use authenticator app' : 'Use recovery code'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('credentials')
                  setTotpCode('')
                  setRecoveryCode('')
                  setError('')
                }}
                className="font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Start over
              </button>
            </div>
          </form>
        )}

        <p className="border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--text-muted)]">
          Invite-only portal. Contact an administrator if you need access or a 2FA reset.
        </p>
      </div>
    </div>
  )
}

export default function AgentLoginPage() {
  return (
    <Suspense fallback={null}>
      <AgentLoginForm />
    </Suspense>
  )
}
