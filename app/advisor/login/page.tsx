'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import { createClient } from '@/lib/supabase'

export default function AdvisorLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const supabase = createClient()
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error || !data.user) {
        throw new Error('Invalid work email or password')
      }
      if (data.user.app_metadata?.role !== 'advisor') {
        await supabase.auth.signOut()
        throw new Error('This account does not have advisor workspace access')
      }

      const { data: factors } = await supabase.auth.mfa.listFactors()
      const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified')
      if (verifiedTotp) {
        setMfaFactorId(verifiedTotp.id)
        return
      }
      router.replace('/advisor')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setLoading(false)
    }
  }

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mfaFactorId) return
    setLoading(true)
    try {
      const supabase = createClient()
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: mfaFactorId,
      })
      if (chErr || !challenge) throw new Error('Could not start MFA challenge')
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code: totpCode.trim(),
      })
      if (verErr) throw new Error('Invalid authenticator code')
      router.replace('/advisor')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--background)] px-4 py-12">
      <Card padding="lg" className="w-full max-w-md space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-light)] px-2.5 py-1 text-xs font-bold text-[var(--primary)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Advisor Workspace</span>
          </div>
          <h1 className="pt-2 text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Sign in to Propcinity Advisor
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Invite-only access for Propcinity advisors and licensed legal reviewers.
          </p>
        </div>

        {!mfaFactorId ? (
          <form onSubmit={handlePasswordSignIn} className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Work email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Password
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <Button type="submit" loading={loading} className="w-full">
              Continue
            </Button>
          </form>
        ) : (
          <form onSubmit={handleMfaVerify} className="space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              6-digit authenticator code
              <input
                required
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 text-center text-lg font-bold tracking-widest text-[var(--text-primary)]"
              />
            </label>
            <Button type="submit" loading={loading} className="w-full">
              Verify &amp; open workspace
            </Button>
          </form>
        )}
      </Card>
    </div>
  )
}
