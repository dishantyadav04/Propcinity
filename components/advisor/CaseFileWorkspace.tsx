'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Check, Lock, Send } from 'lucide-react'
import { toast } from 'sonner'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataSourceNote from '@/components/ui/DataSourceNote'
import { useCaseMessages } from '@/hooks/useCaseMessages'
import { getDefaultLocalityReport } from '@/lib/locality-scoring'
import { formatINR } from '@/lib/finance-calculations'
import { CASE_STAGES, type CaseRecord, type CaseStage } from '@/types/advisor'

interface PrivateNote {
  id: string
  body: string
  created_at: string
}

export function CaseFileWorkspace({
  initialCase,
  initialNotes,
}: {
  initialCase: CaseRecord
  initialNotes: PrivateNote[]
}) {
  const router = useRouter()
  const [kase, setKase] = useState<CaseRecord>(initialCase)
  const [notes, setNotes] = useState<PrivateNote[]>(initialNotes)
  const [activeTab, setActiveTab] = useState<'chat' | 'shortlist' | 'documents' | 'visits' | 'notes'>('chat')
  const [messageDraft, setMessageDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [staleNote, setStaleNote] = useState('')
  const [flaggingStale, setFlaggingStale] = useState(false)
  const [busy, setBusy] = useState(false)

  const { messages, loading: messagesLoading } = useCaseMessages(kase.accepted_at ? kase.id : null)
  const localityBrief = getDefaultLocalityReport(
    (kase.summary?.locality as string) || 'Baner',
    kase.city || 'Pune',
  )

  const postAction = async (payload: Record<string, unknown>) => {
    const res = await fetch(`/api/advisor/cases/${kase.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json.error || 'Action failed')
    return json
  }

  const acceptCase = async () => {
    setBusy(true)
    try {
      await postAction({ action: 'accept' })
      setKase((prev) => ({
        ...prev,
        accepted_at: new Date().toISOString(),
        stage: prev.stage === 'assigned' ? 'intro' : prev.stage,
      }))
      toast.success('Case accepted — full buyer profile unlocked')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not accept case')
    } finally {
      setBusy(false)
    }
  }

  const declineCase = async () => {
    setBusy(true)
    try {
      await postAction({ action: 'decline' })
      toast.success('Case returned to unassigned queue')
      router.replace('/advisor/cases')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not decline case')
    } finally {
      setBusy(false)
    }
  }

  const changeStage = async (stage: CaseStage) => {
    setBusy(true)
    try {
      await postAction({ action: 'update_stage', stage })
      setKase((prev) => ({ ...prev, stage }))
      toast.success(`Stage updated to ${stage}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update stage')
    } finally {
      setBusy(false)
    }
  }

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!messageDraft.trim()) return
    setBusy(true)
    try {
      await postAction({ action: 'send_message', body: messageDraft.trim() })
      setMessageDraft('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Message failed')
    } finally {
      setBusy(false)
    }
  }

  const addPrivateNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteDraft.trim()) return
    setBusy(true)
    try {
      const json = await postAction({ action: 'add_note', body: noteDraft.trim() })
      if (json.note) setNotes((prev) => [json.note as PrivateNote, ...prev])
      setNoteDraft('')
      toast.success('Private advisor note saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Note failed')
    } finally {
      setBusy(false)
    }
  }

  const submitStaleFlag = async () => {
    if (staleNote.trim().length < 3) {
      toast.error('Describe which locality indicator looks stale')
      return
    }
    setFlaggingStale(true)
    try {
      const res = await fetch('/api/advisor/locality-stale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locality_name: localityBrief.localityName,
          note: staleNote.trim(),
        }),
      })
      if (!res.ok) throw new Error('Could not submit stale flag')
      setStaleNote('')
      toast.success('Flagged for Admin locality data review')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Flag failed')
    } finally {
      setFlaggingStale(false)
    }
  }

  // Buyer privacy gate: summary only until the advisor accepts the case
  if (!kase.accepted_at) {
    return (
      <Card padding="lg" className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Badge tone="warning">Pending Acceptance</Badge>
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            Privacy summary view
          </span>
        </div>
        <h1 className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
          New case assignment ({kase.city || 'Pune'})
        </h1>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          Full buyer profile, contact details, and uploaded documents unlock only after you accept this case.
        </p>
        <dl className="grid grid-cols-2 gap-4 rounded-[var(--radius-sm)] bg-[var(--surface-raised)] p-4 text-sm">
          <div>
            <dt className="text-xs font-bold uppercase text-[var(--text-muted)]">Payment mode</dt>
            <dd className="font-bold text-[var(--text-primary)]">{kase.payment_mode || 'Not set'}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase text-[var(--text-muted)]">Property type</dt>
            <dd className="font-bold text-[var(--text-primary)]">{kase.property_type || 'Flat'}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase text-[var(--text-muted)]">Budget ceiling</dt>
            <dd className="font-bold text-[var(--text-primary)]">
              {kase.budget_max ? formatINR(kase.budget_max) : 'Not set'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase text-[var(--text-muted)]">Language</dt>
            <dd className="font-bold text-[var(--text-primary)]">{kase.language || 'English'}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-3">
          <Button onClick={acceptCase} loading={busy}>
            <Check className="h-4 w-4" aria-hidden="true" />
            Accept case
          </Button>
          <Button variant="secondary" onClick={declineCase} disabled={busy}>
            Decline &amp; return to queue
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left column: Buyer profile */}
      <Card padding="md" className="space-y-4 xl:col-span-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Buyer Profile
          </h2>
          <Badge tone="primary">{kase.stage}</Badge>
        </div>
        <p className="text-lg font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          {(kase.summary?.buyer_name as string) || `Case ${kase.id.slice(0, 8)}`}
        </p>
        <dl className="space-y-2.5 text-sm">
          <div>
            <dt className="text-xs font-semibold text-[var(--text-muted)]">City &amp; Language</dt>
            <dd className="font-bold text-[var(--text-primary)]">
              {kase.city || 'Pune'} · {kase.language || 'English'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-[var(--text-muted)]">Funding &amp; Property</dt>
            <dd className="font-bold text-[var(--text-primary)]">
              {kase.payment_mode || 'loan'} · {kase.property_type || 'flat'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-[var(--text-muted)]">Budget Range</dt>
            <dd className="font-bold text-[var(--text-primary)]">
              {kase.budget_max ? formatINR(kase.budget_max) : 'To confirm'}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Centre column: Tabbed work area */}
      <Card padding="none" className="flex min-h-[540px] flex-col overflow-hidden xl:col-span-6">
        <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)] px-4 pt-3">
          {(['chat', 'shortlist', 'documents', 'visits', 'notes'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveTab(t)}
              className={`border-b-2 px-3 pb-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                activeTab === t
                  ? 'border-[var(--primary)] text-[var(--primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {activeTab === 'chat' && (
          <div className="flex flex-1 flex-col">
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {messagesLoading ? (
                <p className="text-xs text-[var(--text-muted)]">Loading conversation...</p>
              ) : messages.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  No messages yet. Introduce yourself and confirm the buyer&apos;s top 3 priorities.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-[var(--radius-sm)] px-4 py-2.5 text-sm ${
                      m.sender_type === 'advisor'
                        ? 'ml-auto bg-[var(--surface-dark)] text-white'
                        : m.sender_type === 'ai'
                          ? 'border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)]'
                          : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {m.sender_type === 'ai' && (
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        AI assistant — not legal or tax advice
                      </p>
                    )}
                    <p className="whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={sendMessage} className="flex gap-2 border-t border-[var(--border)] p-3">
              <input
                type="text"
                value={messageDraft}
                onChange={(e) => setMessageDraft(e.target.value)}
                placeholder="Write a message to the buyer..."
                className="min-h-10 flex-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm"
              />
              <Button type="submit" size="sm" loading={busy}>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Send
              </Button>
            </form>
          </div>
        )}

        {activeTab === 'shortlist' && (
          <div className="p-5 text-sm text-[var(--text-secondary)]">
            Recommended projects attached to this case appear here alongside buyer Decision Room notes.
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="p-5 text-sm text-[var(--text-secondary)]">
            Buyer loan sanction letters, draft agreements, and RERA papers are audit-logged on access.
          </div>
        )}

        {activeTab === 'visits' && (
          <div className="p-5 text-sm text-[var(--text-secondary)]">
            Coordinate guided site visits and upload visit checklists directly into the buyer timeline.
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-4 p-5">
            <div className="flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--warning)]/30 bg-[var(--warning-light)] px-3 py-2 text-xs font-bold text-[#92400E]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Private advisor notes — never visible to the buyer</span>
            </div>
            <form onSubmit={addPrivateNote} className="space-y-2">
              <textarea
                rows={3}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Add an internal note..."
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] p-3 text-sm"
              />
              <Button type="submit" size="sm" loading={busy}>Save private note</Button>
            </form>
            <ul className="space-y-2">
              {notes.map((n) => (
                <li key={n.id} className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-primary)]">
                  {n.body}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Right column: Stage control, private notes summary, locality brief + Flag stale data */}
      <div className="space-y-4 xl:col-span-3">
        <Card padding="md" className="space-y-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Case Stage
            <select
              value={kase.stage}
              disabled={busy}
              onChange={(e) => changeStage(e.target.value as CaseStage)}
              className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--text-primary)]"
            >
              {CASE_STAGES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <p className="text-xs text-[var(--text-muted)]">
            Moving to &ldquo;book&rdquo; is enforced server-side until a licensed advocate signs off verification.
          </p>
        </Card>

        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Locality Brief ({localityBrief.localityName})
            </h3>
            <span className="text-sm font-extrabold text-[var(--primary)]">
              {localityBrief.finalScore}/100
            </span>
          </div>
          <DataSourceNote
            source={localityBrief.outlook.source}
            updatedAt={localityBrief.outlook.updatedAt}
          />
          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Spot outdated locality data?
              <input
                type="text"
                value={staleNote}
                onChange={(e) => setStaleNote(e.target.value)}
                placeholder="e.g. DP road widening started"
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-2.5 py-1.5 text-xs"
              />
            </label>
            <Button
              size="sm"
              variant="secondary"
              loading={flaggingStale}
              onClick={submitStaleFlag}
              className="w-full"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Flag stale data
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}

export default CaseFileWorkspace
