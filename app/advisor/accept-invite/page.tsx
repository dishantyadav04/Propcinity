'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import { createClient } from '@/lib/supabase'

export default function AdvisorAcceptInvitePage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [totpUri, setTotpUri] = useState<string | null>(null)
  const [factorId, setFactorId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)

  const setPasswordAndEnrollMfa = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 12) {
      toast.error('Use a password of at least 12 characters')
      return
    }
    if (password !== confirm) {
      toast.error('Passwords do not match')
      return
    }
    setBusy(true)
    try {
      const supabase = createClient()
      const { error: pwErr } = await supabase.auth.updateUser({ password })
      if (pwErr) throw new Error(pwErr.message)

      const { data: enrolled, error: mfaErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Propcinity Advisor Authenticator',
      })
      if (mfaErr || !enrolled) throw new Error(mfaErr?.message || 'Could not enrol TOTP')
      setFactorId(enrolled.id)
      setTotpUri(enrolled.totp.uri)
      toast.success('Password set — scan QR code to activate 2FA')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Setup failed')
    } finally {
      setBusy(false)
    }
  }

  const verifyTotpAndComplete = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!factorId) return
    setBusy(true)
    try {
      const supabase = createClient()
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId })
      if (chErr || !challenge) throw new Error('Could not start challenge')
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: code.trim(),
      })
      if (vErr) throw new Error('Invalid 6-digit code')

      const res = await fetch('/api/advisor/complete-onboarding', { method: 'POST' })
      if (!res.ok) throw new Error('Could not finalize advisor onboarding')

      toast.success('Welcome to Propcinity Advisor')
      router.replace('/advisor')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--background)] px-4 py-12">
      <Card padding="lg" className="w-full max-w-md space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Activate your advisor account
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Set a strong password and enrol TOTP two-factor authentication before receiving buyer cases.
          </p>
        </div>

        {!totpUri ? (
          <form onSubmit={setPasswordAndEnrollMfa} className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              New password (min 12 characters)
              <input
                required
                type="password"
                minLength={12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 text-sm"
              />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Confirm password
              <input
                required
                type="password"
                minLength={12}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 text-sm"
              />
            </label>
            <Button type="submit" loading={busy} className="w-full">
              Set password &amp; configure 2FA
            </Button>
          </form>
        ) : (
          <form onSubmit={verifyTotpAndComplete} className="space-y-4">
            <div className="flex justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-4">
              <QRCodeSVG value={totpUri} size={180} />
            </div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Enter 6-digit code from your authenticator app
              <input
                required
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 text-center text-lg font-bold tracking-widest"
              />
            </label>
            <Button type="submit" loading={busy} className="w-full">
              Complete onboarding
            </Button>
          </form>
        )}
      </Card>
    </div>
  )
}
