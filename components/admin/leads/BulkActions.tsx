'use client'

import { useState } from 'react'
import { CalendarClock, UserRound, Workflow } from 'lucide-react'
import { toast } from 'sonner'
import Button from '@/components/ui/Button'
import BulkBar from '@/components/admin/ui/BulkBar'
import Modal from '@/components/admin/ui/Modal'
import StatusDialog from '@/components/admin/leads/StatusDialog'
import type { StatusSubmit } from '@/components/admin/leads/StatusDialog'
import { adminFetch } from '@/lib/admin-fetch'
import { fromLocalInput } from '@/lib/lead-format'
import type { Advisor } from '@/types/admin-lead'

type BulkBody = {
  ids: string[]
  action: 'assign' | 'status' | 'follow_up'
  value: string
  lost_reason?: string
  site_visit_at?: string
}

async function runBulk(body: BulkBody): Promise<string | null> {
  try {
    const res = await adminFetch('/api/admin/leads/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => null) as { error?: string } | null
    if (!res.ok) return data?.error ?? 'Could not update these leads'
    return null
  } catch {
    return 'Could not update these leads'
  }
}

export default function BulkActions({
  selectedIds,
  advisors,
  onClear,
  onDone,
}: {
  selectedIds: string[]
  advisors: Advisor[]
  onClear: () => void
  onDone: () => void
}) {
  const [assignOpen, setAssignOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [followOpen, setFollowOpen] = useState(false)
  const [assignee, setAssignee] = useState('unassigned')
  const [followUp, setFollowUp] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const finish = () => {
    onClear()
    onDone()
  }

  const submitAssign = async () => {
    setBusy(true)
    setError('')
    const message = await runBulk({ ids: selectedIds, action: 'assign', value: assignee })
    setBusy(false)
    if (message) {
      setError(message)
      return
    }
    toast.success(assignee === 'unassigned' ? 'Leads unassigned' : 'Leads reassigned')
    setAssignOpen(false)
    finish()
  }

  const submitFollowUp = async () => {
    const iso = fromLocalInput(followUp)
    if (!iso) {
      setError('Choose a date and time')
      return
    }
    setBusy(true)
    setError('')
    const message = await runBulk({ ids: selectedIds, action: 'follow_up', value: iso })
    setBusy(false)
    if (message) {
      setError(message)
      return
    }
    toast.success('Follow-up scheduled')
    setFollowOpen(false)
    finish()
  }

  const submitStatus = async (payload: StatusSubmit): Promise<string | null> => {
    const message = await runBulk({
      ids: selectedIds,
      action: 'status',
      value: payload.status,
      lost_reason: payload.lost_reason ?? undefined,
      site_visit_at: payload.site_visit_at ?? undefined,
    })
    if (message) return message
    toast.success(`${selectedIds.length} leads updated`)
    finish()
    return null
  }

  return (
    <>
      <BulkBar count={selectedIds.length} onClear={onClear}>
        <Button variant="secondary" size="sm" onClick={() => setAssignOpen(true)}>
          <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
          Assign
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setStatusOpen(true)}>
          <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
          Status
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setFollowOpen(true)}>
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Follow up
        </Button>
      </BulkBar>

      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign leads"
        description={`${selectedIds.length} selected`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAssignOpen(false)} disabled={busy}>Cancel</Button>
            <Button size="sm" onClick={submitAssign} loading={busy}>Assign</Button>
          </div>
        }
      >
        <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
          Advisor
          <select
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <option value="unassigned">Unassigned</option>
            {advisors.filter((advisor) => advisor.is_active).map((advisor) => (
              <option key={advisor.id} value={advisor.id}>{advisor.name}</option>
            ))}
          </select>
        </label>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-[var(--danger)]">{error}</p>}
      </Modal>

      <Modal
        open={followOpen}
        onClose={() => setFollowOpen(false)}
        title="Schedule follow-up"
        description={`${selectedIds.length} selected`}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setFollowOpen(false)} disabled={busy}>Cancel</Button>
            <Button size="sm" onClick={submitFollowUp} loading={busy}>Schedule</Button>
          </div>
        }
      >
        <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
          Next follow-up
          <input
            type="datetime-local"
            value={followUp}
            onChange={(event) => setFollowUp(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          />
        </label>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-[var(--danger)]">{error}</p>}
      </Modal>

      <StatusDialog
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title="Set status for selected leads"
        description={`${selectedIds.length} selected`}
        excludedStatuses={['closed_won']}
        submitLabel="Update status"
        onSubmit={submitStatus}
      />
    </>
  )
}
