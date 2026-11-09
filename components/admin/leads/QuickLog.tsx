'use client'

import { useState } from 'react'
import {
  Building2,
  CalendarClock,
  ClipboardList,
  Mail,
  MessageCircle,
  Phone,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import Button from '@/components/ui/Button'
import { adminFetch } from '@/lib/admin-fetch'
import { fromLocalInput } from '@/lib/lead-format'
import { ACTIVITY_OUTCOMES, CONTACT_ACTIVITY_TYPES } from '@/lib/lead-crm'
import type { AdminLead, LeadActivityOutcome, LeadActivityType } from '@/types/admin-lead'

type ClientActivityType = 'note' | 'call' | 'whatsapp' | 'email' | 'follow_up' | 'site_visit'

const TYPES: { value: ClientActivityType; label: string; icon: LucideIcon }[] = [
  { value: 'note', label: 'Note', icon: ClipboardList },
  { value: 'call', label: 'Call', icon: Phone },
  { value: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { value: 'email', label: 'Email', icon: Mail },
  { value: 'follow_up', label: 'Follow-up', icon: CalendarClock },
  { value: 'site_visit', label: 'Site visit', icon: Building2 },
]

const OUTCOME_LABELS: Record<LeadActivityOutcome, string> = {
  connected: 'Connected',
  no_answer: 'No answer',
  busy: 'Busy',
  wrong_number: 'Wrong number',
  callback_requested: 'Callback requested',
  not_interested: 'Not interested',
}

export default function QuickLog({
  lead,
  onLogged,
  defaultType = 'call',
}: {
  lead: Pick<AdminLead, 'id' | 'name' | 'phone'>
  onLogged: () => void
  defaultType?: ClientActivityType
}) {
  const [type, setType] = useState<ClientActivityType>(defaultType)
  const [outcome, setOutcome] = useState<LeadActivityOutcome | ''>('')
  const [body, setBody] = useState('')
  const [nextFollowUp, setNextFollowUp] = useState('')
  const [siteVisit, setSiteVisit] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isContact = CONTACT_ACTIVITY_TYPES.has(type as LeadActivityType)

  const submit = async () => {
    setError('')
    const trimmed = body.trim()
    if (type === 'note' && !trimmed) {
      setError('Add a note before saving')
      return
    }
    if (type === 'follow_up' && !nextFollowUp) {
      setError('Choose when to follow up')
      return
    }
    if (type === 'site_visit' && !siteVisit) {
      setError('Choose the site visit date and time')
      return
    }

    setBusy(true)
    try {
      const res = await adminFetch(`/api/admin/leads/${lead.id}/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          outcome: isContact && outcome ? outcome : undefined,
          body: trimmed || undefined,
          nextFollowUpAt: fromLocalInput(nextFollowUp) ?? undefined,
          siteVisitAt: fromLocalInput(siteVisit) ?? undefined,
        }),
      })
      const data = await res.json().catch(() => null) as { error?: string; autoAdvanced?: boolean } | null
      if (!res.ok) {
        setError(data?.error ?? 'Could not save this activity')
        return
      }
      toast.success(data?.autoAdvanced ? 'Logged — lead moved to Contacted' : 'Activity logged')
      setBody('')
      setOutcome('')
      setNextFollowUp('')
      setSiteVisit('')
      onLogged()
    } catch {
      setError('Could not save this activity')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6" role="group" aria-label="Activity type">
        {TYPES.map((item) => {
          const Icon = item.icon
          const active = type === item.value
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setType(item.value)}
              aria-pressed={active}
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-xs)] border px-1 text-xs font-bold transition-colors ${
                active
                  ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          )
        })}
      </div>

      {isContact && (
        <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
          Outcome
          <select
            value={outcome}
            onChange={(event) => setOutcome(event.target.value as LeadActivityOutcome | '')}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            <option value="">No outcome</option>
            {ACTIVITY_OUTCOMES.map((value) => (
              <option key={value} value={value}>{OUTCOME_LABELS[value]}</option>
            ))}
          </select>
        </label>
      )}

      <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
        {type === 'note' ? 'Note' : 'What happened'}
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          placeholder={type === 'note' ? 'Add context for the next person…' : 'Optional summary'}
          className="mt-1.5 w-full resize-y rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        />
      </label>

      {(isContact || type === 'follow_up') && (
        <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
          Next follow-up
          <input
            type="datetime-local"
            value={nextFollowUp}
            onChange={(event) => setNextFollowUp(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          />
        </label>
      )}

      {type === 'site_visit' && (
        <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
          Site visit date and time
          <input
            type="datetime-local"
            value={siteVisit}
            onChange={(event) => setSiteVisit(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          />
        </label>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>}

      <Button onClick={submit} loading={busy} className="w-full sm:w-auto">
        Log activity
      </Button>
      <p className="text-xs text-[var(--text-muted)]">
        Calls, WhatsApp and email mark {lead.name.split(' ')[0] || 'this lead'} as contacted.
      </p>
    </div>
  )
}
