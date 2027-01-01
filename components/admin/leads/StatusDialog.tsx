'use client'

import { useState } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/admin/ui/Modal'
import { LEAD_STATUS_OPTIONS, fromLocalInput, toLocalInput } from '@/lib/lead-format'
import { LOST_REASONS, LOST_REASON_LABELS } from '@/lib/lead-crm'
import type { LeadStatus } from '@/types/admin-lead'

export type StatusSubmit = {
  status: LeadStatus
  lost_reason: string | null
  site_visit_at: string | null
  closed_value: number | null
}

export default function StatusDialog({
  open,
  onClose,
  title,
  description,
  currentStatus,
  initialLostReason,
  initialSiteVisitAt,
  initialClosedValue,
  excludedStatuses = [],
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
  initialClosedValue?: number | null
  excludedStatuses?: LeadStatus[]
  submitLabel?: string
  onSubmit: (payload: StatusSubmit) => Promise<string | null>
}) {
  const [status, setStatus] = useState<LeadStatus | ''>(currentStatus ?? '')
  const [lostReason, setLostReason] = useState(initialLostReason ?? '')
  const [siteVisitAt, setSiteVisitAt] = useState(toLocalInput(initialSiteVisitAt))
  const [closedValue, setClosedValue] = useState(
    initialClosedValue != null ? String(initialClosedValue) : '',
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [prevSyncProps, setPrevSyncProps] = useState({
    open,
    currentStatus,
    initialLostReason,
    initialSiteVisitAt,
    initialClosedValue,
  })
  if (
    prevSyncProps.open !== open ||
    prevSyncProps.currentStatus !== currentStatus ||
    prevSyncProps.initialLostReason !== initialLostReason ||
    prevSyncProps.initialSiteVisitAt !== initialSiteVisitAt ||
    prevSyncProps.initialClosedValue !== initialClosedValue
  ) {
    setPrevSyncProps({
      open,
      currentStatus,
      initialLostReason,
      initialSiteVisitAt,
      initialClosedValue,
    })
    if (open) {
      setStatus(currentStatus ?? '')
      setLostReason(initialLostReason ?? '')
      setSiteVisitAt(toLocalInput(initialSiteVisitAt))
      setClosedValue(initialClosedValue != null ? String(initialClosedValue) : '')
      setError('')
      setBusy(false)
    }
  }

  const submit = async () => {
    setError('')
    if (!status) {
      setError('Choose a status')
      return
    }
    const requiresReason = status === 'closed_lost' || status === 'rejected'
    if (requiresReason && !lostReason) {
      setError('Choose why this lead was lost')
      return
    }
    let dealValue: number | null = null
    if (status === 'closed_won') {
      dealValue = Number(closedValue)
      if (!Number.isFinite(dealValue) || dealValue <= 0) {
        setError('Enter the final deal value')
        return
      }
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
      lost_reason: requiresReason ? lostReason : null,
      site_visit_at: status === 'site_visit_scheduled' ? visitIso : null,
      closed_value: dealValue,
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
        <label className="block text-xs font-semibold text-[var(--text-secondary)]">
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as LeadStatus | '')
              setError('')
            }}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          >
            <option value="">Choose a status</option>
            {LEAD_STATUS_OPTIONS.filter((option) => !excludedStatuses.includes(option.value)).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        {status && (status === 'closed_lost' || status === 'rejected') && (
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Lost reason
            <select
              value={lostReason}
              onChange={(event) => setLostReason(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            >
              <option value="">Choose a reason</option>
              {LOST_REASONS.map((reason) => (
                <option key={reason} value={reason}>{LOST_REASON_LABELS[reason]}</option>
              ))}
            </select>
          </label>
        )}

        {status === 'closed_won' && (
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Final deal value (INR)
            <input
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              value={closedValue}
              onChange={(event) => setClosedValue(event.target.value)}
              placeholder="e.g. 8500000"
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 font-mono text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
            <span className="mt-1 block text-xs font-normal text-[var(--text-muted)]">
              The final agreed deal value.
            </span>
          </label>
        )}

        {status === 'site_visit_scheduled' && (
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Site visit date and time
            <input
              type="datetime-local"
              value={siteVisitAt}
              onChange={(event) => setSiteVisitAt(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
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
