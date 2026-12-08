'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataSourceNote from '@/components/ui/DataSourceNote'
import type { VerificationSummaryRecord } from '@/types/advisor'

interface VerificationSummaryGateProps {
  caseId: string
  projectId: string
  projectName: string
  verification: VerificationSummaryRecord | null
  advocateName: string | null
}

const STATUS_META = {
  green: {
    label: 'VERIFIED — CLEAR TO PROCEED',
    bg: 'border-[#16A34A]/30 bg-[#16A34A]/10 text-[#14532D]',
    icon: CheckCircle2,
  },
  amber: {
    label: 'VERIFIED WITH WATCH-OUTS',
    bg: 'border-[#D97706]/30 bg-[#D97706]/10 text-[#78350F]',
    icon: AlertTriangle,
  },
  red: {
    label: 'HIGH RISK — RED FLAGS FOUND',
    bg: 'border-[#DC2626]/30 bg-[#DC2626]/10 text-[#7F1D1D]',
    icon: ShieldAlert,
  },
  pending: {
    label: 'PENDING LICENSED ADVOCATE REVIEW',
    bg: 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)]',
    icon: Lock,
  },
} as const

export default function VerificationSummaryGate({
  caseId,
  projectId,
  projectName,
  verification: initialVerification,
  advocateName,
}: VerificationSummaryGateProps) {
  const router = useRouter()
  const [verification, setVerification] = useState(initialVerification)
  const [redChecked, setRedChecked] = useState(Boolean(initialVerification?.buyer_acknowledged_at))
  const [acknowledging, setAcknowledging] = useState(false)
  const [booking, setBooking] = useState(false)

  const statusKey = verification?.status ?? 'pending'
  const meta = STATUS_META[statusKey]
  const BannerIcon = meta.icon

  const isSignedOff = Boolean(verification?.signed_off_at)
  const isRed = verification?.status === 'red'
  const isAcknowledged = Boolean(verification?.buyer_acknowledged_at)
  const canBook = isSignedOff && (!isRed || isAcknowledged)

  const acknowledgeRedFlags = async () => {
    if (!verification || !redChecked) return
    setAcknowledging(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/verification/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verification_id: verification.id, confirmed: true }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not record acknowledgement')
        return
      }
      setVerification(json.verification)
      toast.success('Risk acknowledgement recorded in your Case File')
    } finally {
      setAcknowledging(false)
    }
  }

  const proceedToBooking = async () => {
    setBooking(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: projectId }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Booking gate not cleared yet')
        return
      }
      toast.success('Verification gate cleared — moving your case to booking!')
      router.push('/case')
    } finally {
      setBooking(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--primary)]">
          Pre-Booking Verification Gate
        </p>
        <h1
          className="mt-1 text-2xl font-extrabold text-[var(--text-primary)] md:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {projectName}
        </h1>
      </div>

      <div className={`rounded-[var(--radius)] border p-5 ${meta.bg}`}>
        <div className="flex items-start gap-3">
          <BannerIcon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider">{meta.label}</p>
            {isSignedOff && verification?.signed_off_at ? (
              <p className="text-sm font-semibold">
                Reviewed by a licensed advocate: {advocateName ?? 'Propcinity Legal Panel'} ·{' '}
                {new Date(verification.signed_off_at).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            ) : (
              <p className="text-sm">
                Booking stays locked until a human licensed advocate completes title, approvals, MahaRERA, and locality risk review.
              </p>
            )}
          </div>
        </div>
      </div>

      {verification && (
        <>
          <Card padding="lg" className="space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Document & Legal Findings
            </h2>
            <div className="space-y-3">
              {(verification.findings ?? []).map((finding, idx) => (
                <div
                  key={`${finding.category}-${idx}`}
                  className="rounded-[var(--radius-sm)] border border-[var(--border)] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--text-primary)]">{finding.label}</p>
                    <Badge
                      tone={
                        finding.status === 'green'
                          ? 'success'
                          : finding.status === 'red'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {finding.status.toUpperCase()}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{finding.summary}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card padding="lg" className="space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Locality Risk Checks (DP, Zoning, Reservations, Flood, Disputes)
            </h2>
            {(verification.locality_flags ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No adverse locality risk flags recorded for this project.
              </p>
            ) : (
              <div className="space-y-3">
                {verification.locality_flags.map((flag, idx) => (
                  <div
                    key={`${flag.category}-${idx}`}
                    className="rounded-[var(--radius-sm)] border border-[var(--border)] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                        {flag.category}
                      </span>
                      <Badge
                        tone={
                          flag.severity === 'green'
                            ? 'success'
                            : flag.severity === 'red'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {flag.severity.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{flag.summary}</p>
                    <div className="mt-2">
                      <DataSourceNote source={flag.source} updatedAt={flag.updatedAt} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {verification.advocate_notes && (
            <Card padding="lg" className="space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <ShieldCheck className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                Licensed Advocate Sign-Off Opinion
              </h2>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-primary)]">
                {verification.advocate_notes}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Note: This opinion is issued by a human licensed advocate and is not AI-generated legal advice.
              </p>
            </Card>
          )}

          {isRed && isSignedOff && !isAcknowledged && (
            <Card padding="lg" className="border-[#DC2626]/40 bg-[#DC2626]/5 space-y-3">
              <p className="text-sm font-extrabold text-[#7F1D1D]">
                Explicit acknowledgement required for red flags
              </p>
              <label className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={redChecked}
                  onChange={(e) => setRedChecked(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#DC2626]"
                />
                <span>
                  I have read the licensed advocate&apos;s red-flag findings above and still choose to proceed at my own informed discretion.
                </span>
              </label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!redChecked || acknowledging}
                onClick={() => void acknowledgeRedFlags()}
              >
                {acknowledging ? 'Recording...' : 'Record my acknowledgement'}
              </Button>
            </Card>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <p className="text-sm font-bold text-[var(--text-primary)]">Ready to proceed to booking?</p>
          <p className="text-xs text-[var(--text-muted)]">
            {canBook
              ? 'Verification gate is satisfied. Proceeding moves your Case File to the Booking stage.'
              : 'Disabled until a licensed advocate signs off (and any red flags are acknowledged).'}
          </p>
        </div>
        <Button type="button" disabled={!canBook || booking} onClick={() => void proceedToBooking()}>
          {booking ? 'Advancing...' : 'Proceed to booking'}
        </Button>
      </div>
    </div>
  )
}
