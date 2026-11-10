'use client'

import { useState } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/admin/ui/Modal'
import { fromLocalInput, toLocalInput } from '@/lib/lead-format'
import {
  CONSULTATION_CANCEL_LABELS,
  CONSULTATION_CANCEL_REASONS,
  type ConsultationCancelReason,
} from '@/lib/lead-consultation'

export type ConsultationSubmit =
  | { action: 'reschedule'; site_visit_at: string }
  | { action: 'cancel'; cancel_reason: ConsultationCancelReason }

/**
 * Mounted only while open (the parent uses a conditional render), so initial
 * props are read once and every close resets the form naturally.
 */
export default function ConsultationDialog({
  onClose,
  initialSiteVisitAt,
  initialMode = 'reschedule',
  onSubmit,
}: {
  onClose: () => void
  initialSiteVisitAt?: string | null
  initialMode?: 'reschedule' | 'cancel'
  onSubmit: (payload: ConsultationSubmit) => Promise<string | null>
}) {
  const [mode, setMode] = useState<'reschedule' | 'cancel'>(initialMode)
  const [siteVisitAt, setSiteVisitAt] = useState(() => toLocalInput(initialSiteVisitAt))
  const [reason, setReason] = useState<ConsultationCancelReason>('buyer_cancelled')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setError('')

    let payload: ConsultationSubmit

    if (mode === 'reschedule') {
      const iso = fromLocalInput(siteVisitAt)
      if (!iso || new Date(iso).getTime() <= Date.now()) {
        setError('Choose a future date and time for the consultation')
        return
      }
      payload = { action: 'reschedule', site_visit_at: iso }
    } else {
      payload = { action: 'cancel', cancel_reason: reason }
    }

    setBusy(true)
    const message = await onSubmit(payload)
    setBusy(false)
    if (message) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title="Manage consultation"
      description="Change the scheduled visit or record a cancellation."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>Close</Button>
          <Button size="sm" onClick={submit} loading={busy}>
            {mode === 'reschedule' ? 'Reschedule' : 'Cancel consultation'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Consultation action">
          <button
            type="button"
            onClick={() => { setMode('reschedule'); setError('') }}
            aria-pressed={mode === 'reschedule'}
            className={`min-h-11 rounded-[var(--radius-xs)] border px-3 text-sm font-bold ${mode === 'reschedule' ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-strong)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)]'}`}
          >
            Reschedule
          </button>
          <button
            type="button"
            onClick={() => { setMode('cancel'); setError('') }}
            aria-pressed={mode === 'cancel'}
            className={`min-h-11 rounded-[var(--radius-xs)] border px-3 text-sm font-bold ${mode === 'cancel' ? 'border-[var(--danger)] bg-[var(--surface-raised)] text-[var(--danger)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)]'}`}
          >
            Cancel
          </button>
        </div>

        {mode === 'reschedule' ? (
          <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
            New date and time
            <input
              type="datetime-local"
              value={siteVisitAt}
              onChange={(event) => setSiteVisitAt(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            />
          </label>
        ) : (
          <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
            Cancellation reason
            <select
              value={reason}
              onChange={(event) => setReason(event.target.value as ConsultationCancelReason)}
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              {CONSULTATION_CANCEL_REASONS.map((value) => (
                <option key={value} value={value}>{CONSULTATION_CANCEL_LABELS[value]}</option>
              ))}
            </select>
          </label>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>
        )}
      </div>
    </Modal>
  )
}
