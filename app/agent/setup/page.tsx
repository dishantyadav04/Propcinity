'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { BrandLogo } from '@/components/brand/BrandLogo'

interface InviteDetails {
  name: string
  email: string
  canAccessLoan: boolean
  canAccessProperty: boolean
  totpUri: string
  totpManualKey: string
}

function AgentSetupContent() {
  const searchParams = useSearchParams()
  const token = searchParams?.get('token')?.trim() ?? ''

  const [loading, setLoading] = useState(true)
  const [invite, setInvite] = useState<InviteDetails | null>(null)
  const [loadError, setLoadError] = useState('')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [copiedKey, setCopiedKey] = useState(false)

  // Step after activation: display 8 single-use recovery codes once
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [redirectTo, setRedirectTo] = useState('/')
  const [savedConfirmed, setSavedConfirmed] = useState(false)
  const [copiedCodes, setCopiedCodes] = useState(false)

  useEffect(() => {
    if (!token) {
      setLoadError('Missing invite token. Open the setup link sent by your administrator.')
      setLoading(false)
      return
    }
    let active = true
    void (async () => {
      try {
        const res = await fetch(`/api/agent/setup?token=${encodeURIComponent(token)}`, {
          cache: 'no-store',
        })
        const data = await res.json().catch(() => ({}))
        if (!active) return
        if (!res.ok) {
          setLoadError(data.error || 'This invite link is invalid or expired.')
        } else {
          setInvite(data as InviteDetails)
        }
      } catch {
        if (active) setLoadError('Could not validate invite link. Please reload.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [token])

  const copyManualKey = async () => {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(invite.totpManualKey)
      setCopiedKey(true)
      setTimeout(() => setCopiedKey(false), 2000)
    } catch {
      toast.error('Could not copy key')
    }
  }

  const copyRecoveryCodes = async () => {
    if (!recoveryCodes) return
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'))
      setCopiedCodes(true)
      toast.success('Recovery codes copied')
      setTimeout(() => setCopiedCodes(false), 2500)
    } catch {
      toast.error('Could not copy recovery codes')
    }
  }

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError('')

    if (password.length < 12) {
      setSubmitError('Password must be at least 12 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.')
      return
    }
    const cleanCode = totpCode.replace(/\s+/g, '')
    if (!/^\d{6}$/.test(cleanCode)) {
      setSubmitError('Enter the 6-digit code from your authenticator app.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/agent/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token, password, totpCode: cleanCode }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setSubmitError(data.error || 'Could not complete setup.')
        setSubmitting(false)
        return
      }

      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : [])
      setRedirectTo(typeof data.redirectTo === 'string' ? data.redirectTo : '/')
    } catch {
      setSubmitError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="architectural-grid flex min-h-screen items-center justify-center bg-[var(--background)] px-6">
        <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Validating your invite link...
        </div>
      </div>
    )
  }

  if (loadError || !invite) {
    return (
      <div className="architectural-grid flex min-h-screen items-center justify-center bg-[var(--background)] px-6 py-12">
        <div className="w-full max-w-md space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-7 shadow-[var(--shadow-md)]">
          <BrandLogo className="h-[22px]" priority />
          <div className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
            <div>
              <h1 className="text-sm font-bold text-[var(--text-primary)]">Invite link unavailable</h1>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{loadError}</p>
            </div>
          </div>
          <a
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
          >
            Go to sign in
          </a>
        </div>
      </div>
    )
  }

  if (recoveryCodes) {
    return (
      <div className="architectural-grid flex min-h-screen items-center justify-center bg-[var(--background)] px-6 py-12">
        <div className="w-full max-w-lg space-y-5 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-7 shadow-[var(--shadow-md)]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[var(--success)]" aria-hidden="true" />
            <h1
              className="text-xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Save your backup recovery codes
            </h1>
          </div>

          <p className="text-sm text-[var(--text-secondary)]">
            Your account and 2FA are active. Store these 8 single-use codes in a password manager. They will not be shown again and let you sign in if you lose your phone.
          </p>

          <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] p-4 font-mono text-sm font-semibold text-[var(--text-primary)]">
            {recoveryCodes.map((code) => (
              <div key={code} className="rounded bg-[var(--surface)] px-3 py-1.5 text-center">
                {code}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={copyRecoveryCodes}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
          >
            {copiedCodes ? <Check className="h-4 w-4 text-[var(--success)]" /> : <Copy className="h-4 w-4" />}
            {copiedCodes ? 'Copied all 8 codes' : 'Copy all recovery codes'}
          </button>

          <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={savedConfirmed}
              onChange={(e) => setSavedConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--primary-strong)]"
            />
            <span>I have stored these recovery codes somewhere safe.</span>
          </label>

          <button
            type="button"
            disabled={!savedConfirmed}
            onClick={() => window.location.assign(redirectTo)}
            className="flex w-full items-center justify-center rounded-[var(--radius-sm)] bg-[var(--primary-strong)] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#AD2E00] disabled:opacity-40"
          >
            Continue to Agent Portal
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="architectural-grid flex min-h-screen items-center justify-center bg-[var(--background)] px-6 py-12">
      <div className="w-full max-w-xl space-y-6 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-7 shadow-[var(--shadow-md)]">
        <div className="space-y-2 border-b border-[var(--border)] pb-4">
          <BrandLogo className="h-[20px]" priority />
          <h1
            className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Activate your Agent Account
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Hi <span className="font-semibold text-[var(--text-primary)]">{invite.name}</span> ({invite.email}). Set a strong password and pair your authenticator app to finish onboarding.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {invite.canAccessLoan && (
              <span className="rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2 py-0.5 text-xs font-semibold text-[var(--primary-strong)]">
                Loan Desk
              </span>
            )}
            {invite.canAccessProperty && (
              <span className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                Property Desk
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleActivate} className="space-y-6">
          {/* Step 1: Password */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              1. Create a strong password
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                New password
                <input
                  type="password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 12 chars, A-z + 0-9"
                  className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Confirm password
                <input
                  type="password"
                  required
                  minLength={12}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                />
              </label>
            </div>
          </div>

          {/* Step 2: TOTP QR */}
          <div className="space-y-3 border-t border-[var(--border)] pt-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              2. Scan QR with Google Authenticator, Authy, or 1Password
            </h2>

            <div className="flex flex-col items-center gap-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-4 sm:flex-row">
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-white p-3">
                <QRCodeSVG value={invite.totpUri} size={156} level="M" />
              </div>
              <div className="min-w-0 flex-1 space-y-2.5 text-xs text-[var(--text-secondary)]">
                <p>
                  Open your authenticator app, choose <strong>Scan a QR code</strong>, or enter this setup key manually:
                </p>
                <div className="flex items-center gap-2">
                  <code className="block flex-1 truncate rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                    {invite.totpManualKey}
                  </code>
                  <button
                    type="button"
                    onClick={copyManualKey}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                  >
                    {copiedKey ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <label className="block pt-1 text-xs font-semibold text-[var(--text-secondary)]">
                  Enter the 6-digit code shown in your app
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9 ]*"
                    maxLength={7}
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/[^0-9 ]/g, ''))}
                    placeholder="000 000"
                    className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-center font-mono text-xl tracking-[0.3em] text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </label>
              </div>
            </div>
          </div>

          {submitError && (
            <p role="alert" className="text-sm font-medium text-[var(--danger)]">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#AD2E00] disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Activating account...' : 'Verify 2FA & Activate Account'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function AgentSetupPage() {
  return (
    <Suspense fallback={null}>
      <AgentSetupContent />
    </Suspense>
  )
}
