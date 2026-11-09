'use client'

import { useEffect, useState } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/admin/ui/Modal'
import { LEAD_STATUS_OPTIONS, fromLocalInput, toLocalInput } from '@/lib/lead-format'
import { LOST_REASONS, LOST_REASON_LABELS, isClosedStatus } from '@/lib/lead-crm'
import type { LeadStatus } from '@/types/admin-lead'

export type StatusSubmit = {
  status: LeadStatus
  lost_reason: string | null
  site_visit_at: string | null
}

export default function StatusDialog({
  open,
  onClose,
  title,
  description,
  currentStatus,
  initialLostReason,
  initialSiteVisitAt,
  submitLabel = 'Save status',
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: React.ReactNode
  currentStatus?: LeadStatus | null
  initialLostReason?: string | null
  initialSiteVisitAt?: string | null
  submitLabel?: string
  onSubmit: (payload: StatusSubmit) => Promise<string | null>
}) {
  const [status, setStatus] = useState<LeadStatus | ''>(currentStatus ?? '')
  const [lostReason, setLostReason] = useState(initialLostReason ?? '')
  const [siteVisitAt, setSiteVisitAt] = useState(toLocalInput(initialSiteVisitAt))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setStatus(currentStatus ?? '')
    setLostReason(initialLostReason ?? '')
    setSiteVisitAt(toLocalInput(initialSiteVisitAt))
    setError('')
    setBusy(false)
  }, [open, currentStatus, initialLostReason, initialSiteVisitAt])

  const submit = async () => {
    setError('')
    if (!status) {
      setError('Choose a status')
      return
    }
    if (isClosedStatus(status) && !lostReason) {
      setError('Choose why this lead was lost')
      return
    }
    const visitIso = fromLocalInput(siteVisitAt)
    if (status === 'site_visit_scheduled') {
      if (!visitIso || new Date(visitIso).getTime() <= Date.now()) {
        setError('Choose a future date and time for the site visit')
        return
      }
    }

    setBusy(true)
    const message = await onSubmit({
      status,
      lost_reason: isClosedStatus(status) ? lostReason : null,
      site_visit_at: status === 'site_visit_scheduled' ? visitIso : null,
    })
    setBusy(false)
    if (message) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={description}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={submit} loading={busy}>{submitLabel}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as LeadStatus | '')
              setError('')
            }}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <option value="">Choose a status</option>
            {LEAD_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        {status && isClosedStatus(status) && (
          <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
            Lost reason
            <select
              value={lostReason}
              onChange={(event) => setLostReason(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <option value="">Choose a reason</option>
              {LOST_REASONS.map((reason) => (
                <option key={reason} value={reason}>{LOST_REASON_LABELS[reason]}</option>
              ))}
            </select>
          </label>
        )}

        {status === 'site_visit_scheduled' && (
          <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
            Site visit date and time
            <input
              type="datetime-local"
              value={siteVisitAt}
              onChange={(event) => setSiteVisitAt(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>
        )}
      </div>
    </Modal>
  )
}
