'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  ArrowRight,
  Bot,
  Calendar,
  FileText,
  Landmark,
  MessageSquare,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import ProgressTimeline, { BUYER_JOURNEY_STAGES, type TimelineStage } from '@/components/ui/ProgressTimeline'
import { useCaseMessages } from '@/hooks/useCaseMessages'
import { formatINR } from '@/lib/finance-calculations'
import type {
  CaseEventRecord,
  CaseMessageRecord,
  CaseRecord,
  CaseStage,
  VerificationSummaryRecord,
} from '@/types/advisor'

interface PublicAdvisor {
  id: string
  name: string
  avatar_url?: string | null
  staff_role?: string
  cities?: string[]
  languages?: string[]
  years_experience?: number | null
  bio?: string | null
}

export interface BuyerCasePayload {
  case: CaseRecord | null
  advisor: PublicAdvisor | null
  events: CaseEventRecord[]
  verifications: VerificationSummaryRecord[]
  messages: CaseMessageRecord[]
}

const CASE_TABS = [
  { id: 'overview', label: 'Overview', icon: Sparkles },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'visits', label: 'Visits', icon: Calendar },
  { id: 'verification', label: 'Verification', icon: ShieldCheck },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'negotiation', label: 'Negotiation', icon: Scale },
  { id: 'loan', label: 'Loan / Plan', icon: Landmark },
  { id: 'tracking', label: 'Tracking', icon: TrendingUp },
] as const

type CaseTabId = (typeof CASE_TABS)[number]['id']

const STAGE_TO_TIMELINE_INDEX: Record<CaseStage, number> = {
  assigned: 2,
  intro: 2,
  explore: 1,
  recommend: 2,
  pre_approval: 3,
  verification: 3,
  negotiate: 4,
  book: 4,
  loan_or_plan: 5,
  agreement: 6,
  tracking: 7,
  handover: 8,
  after_sale: 8,
  closed: 8,
  lost: 8,
}

function buildTimeline(stage: CaseStage): TimelineStage[] {
  const activeIdx = STAGE_TO_TIMELINE_INDEX[stage] ?? 0
  return BUYER_JOURNEY_STAGES.map((s, idx) => ({
    id: s.id,
    label: s.label,
    status: idx < activeIdx ? 'completed' : idx === activeIdx ? 'current' : 'upcoming',
  }))
}

function nextStepCopy(stage: CaseStage): { title: string; body: string; ctaLabel: string; targetTab: CaseTabId } {
  switch (stage) {
    case 'explore':
    case 'recommend':
      return {
        title: 'Review your curated shortlist with an advisor',
        body: 'Confirm your top 2-3 projects so your advisor can schedule guided visits and initiate verification.',
        ctaLabel: 'Message advisor',
        targetTab: 'messages',
      }
    case 'assigned':
    case 'intro':
      return {
        title: 'Schedule guided site visits',
        body: 'Visit shortlisted projects with your Propcinity advisor — your phone number stays private from developers.',
        ctaLabel: 'Book a guided visit',
        targetTab: 'visits',
      }
    case 'pre_approval':
    case 'verification':
      return {
        title: 'Complete pre-booking legal verification',
        body: 'Every project requires a licensed advocate sign-off on title, RERA, and locality risk flags before booking.',
        ctaLabel: 'Open verification gate',
        targetTab: 'verification',
      }
    case 'negotiate':
    case 'book':
    case 'loan_or_plan':
    case 'agreement':
      return {
        title: 'Finalise negotiation & payment plan',
        body: 'Compare quoted total outlay against locality medians and align your loan sanction or cash milestone schedule.',
        ctaLabel: 'Review negotiation',
        targetTab: 'negotiation',
      }
    default:
      return {
        title: 'Track milestones through handover',
        body: 'Keep RERA construction updates, snagging checks, and registered documents organized in one case file.',
        ctaLabel: 'Open tracking',
        targetTab: 'tracking',
      }
  }
}

async function fetchBuyerCase(): Promise<BuyerCasePayload> {
  const res = await fetch('/api/cases', { cache: 'no-store' })
  if (!res.ok) throw new Error('Could not load case')
  return (await res.json()) as BuyerCasePayload
}

export default function BuyerCaseClient({
  initialData,
  extraTabsContent,
}: {
  initialData?: BuyerCasePayload
  extraTabsContent?: Partial<Record<'documents' | 'negotiation' | 'tracking', React.ReactNode>>
}) {
  const [data, setData] = useState<BuyerCasePayload | null>(initialData ?? null)
  const [loading, setLoading] = useState(!initialData)
  const [tab, setTab] = useState<CaseTabId>('overview')
  const [creating, setCreating] = useState(false)

  // Chat state
  const [draft, setDraft] = useState('')
  const [askAi, setAskAi] = useState(false)
  const [sending, setSending] = useState(false)

  // Visit scheduler state
  const [visitProject, setVisitProject] = useState('')
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('11:00 AM')
  const [visitNotes, setVisitNotes] = useState('')
  const [schedulingVisit, setSchedulingVisit] = useState(false)

  const caseRow = data?.case ?? null
  const { messages: liveMessages, setMessages } = useCaseMessages(caseRow?.id ?? '')
  const messages = liveMessages.length > 0 ? liveMessages : (data?.messages ?? [])

  useEffect(() => {
    if (initialData) return
    let active = true
    fetchBuyerCase()
      .then((payload) => {
        if (active) setData(payload)
      })
      .catch(() => {
        if (active) toast.error('Could not load your Case File')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [initialData])

  const reloadCase = async () => {
    try {
      const payload = await fetchBuyerCase()
      setData(payload)
    } catch {
      toast.error('Could not refresh Case File')
    }
  }

  const openNewCase = async () => {
    setCreating(true)
    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: 'Pune',
          payment_mode: 'loan',
          property_type: 'flat',
          language: 'English',
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not open consulting case')
        return
      }
      toast.success('Your consulting Case File is ready')
      await reloadCase()
    } finally {
      setCreating(false)
    }
  }

  const sendMessage = async (handOffToHuman = false) => {
    if (!caseRow) return
    const text = handOffToHuman
      ? 'Requesting direct follow-up from my assigned human advisor.'
      : draft.trim()
    if (!text) return

    setSending(true)
    try {
      const res = await fetch(`/api/cases/${caseRow.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          body: text,
          request_ai_assist: handOffToHuman ? false : askAi,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not send message')
        return
      }
      if (json?.message) {
        setMessages((prev) => (prev.some((m) => m.id === json.message.id) ? prev : [...prev, json.message]))
      }
      if (json?.aiMessage) {
        setMessages((prev) => (prev.some((m) => m.id === json.aiMessage.id) ? prev : [...prev, json.aiMessage]))
      }
      if (!handOffToHuman) setDraft('')
      if (handOffToHuman) toast.success('Human advisor notified')
    } finally {
      setSending(false)
    }
  }

  const scheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!caseRow) return
    if (!visitProject.trim() || !visitDate.trim()) {
      toast.error('Enter project name and preferred date.')
      return
    }
    setSchedulingVisit(true)
    try {
      const res = await fetch(`/api/cases/${caseRow.id}/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_name: visitProject.trim(),
          preferred_date: visitDate,
          preferred_time: visitTime,
          notes: visitNotes.trim() || undefined,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not request visit')
        return
      }
      toast.success('Guided site visit requested — your advisor will confirm.')
      setVisitProject('')
      setVisitDate('')
      setVisitNotes('')
      await reloadCase()
    } finally {
      setSchedulingVisit(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8" aria-busy="true">
        <div className="h-9 w-56 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-raised)]" />
        <div className="h-24 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
        <div className="h-72 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
      </div>
    )
  }

  if (!caseRow) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-12">
        <EmptyState
          icon={<UserCheck className="h-6 w-6" />}
          title="Start your shared consulting Case File"
          description="Keep your shortlist, guided visits, advocate verification, negotiation, and tracking in one place with a dedicated Pune advisor — free for buyers."
          actionLabel={creating ? 'Opening case...' : 'Open my Case File'}
          onAction={() => void openNewCase()}
        />
        <div className="text-center">
          <Link
            href="/start"
            className="text-xs font-bold text-[var(--primary)] hover:underline"
          >
            Or build your decision profile first
          </Link>
        </div>
      </div>
    )
  }

  const advisor = data?.advisor ?? null
  const events = data?.events ?? []
  const verifications = data?.verifications ?? []
  const nextStep = nextStepCopy(caseRow.stage)
  const timelineStages = buildTimeline(caseRow.stage)

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--primary)]">
            Shared Consulting Case File
          </p>
          <h1
            className="mt-1 text-2xl font-extrabold text-[var(--text-primary)] md:text-3xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            My Home-Buying Case
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {caseRow.city} · {(caseRow.property_type ?? 'flat').toUpperCase()} ·{' '}
            {(caseRow.payment_mode ?? 'loan') === 'loan' ? 'Home loan buyer' : 'Self-funded / cash buyer'}
            {caseRow.budget_max ? ` · Budget up to ${formatINR(caseRow.budget_max)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/shortlist"
            className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
          >
            View shortlist
          </Link>
          <Link
            href="/decision-room"
            className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
          >
            Decision Room
          </Link>
        </div>
      </div>

      <Card padding="md">
        <ProgressTimeline stages={timelineStages} />
      </Card>

      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide" role="tablist" aria-label="Case sections">
        {CASE_TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] px-3.5 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#141414] text-white'
                  : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
              {id === 'messages' && messages.length > 0 && (
                <span className="rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {messages.length}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card padding="lg" className="border-[var(--primary)]/25 bg-[#FFF1EC]/40">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--primary)]">Next step</p>
              <h2 className="mt-1 text-lg font-extrabold text-[var(--text-primary)]">{nextStep.title}</h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{nextStep.body}</p>
              <div className="mt-4">
                <Button type="button" size="sm" onClick={() => setTab(nextStep.targetTab)}>
                  {nextStep.ctaLabel}
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </Card>

            <Card padding="lg" className="space-y-4">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Case activity log
              </h2>
              {events.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Activity updates such as advisor assignment, visits, and advocate verification sign-off will appear here.
                </p>
              ) : (
                <ol className="space-y-3 border-l-2 border-[var(--border)] pl-4">
                  {events.map((ev) => (
                    <li key={ev.id} className="text-sm">
                      <p className="font-bold capitalize text-[var(--text-primary)]">
                        {ev.kind.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {new Date(ev.created_at).toLocaleString('en-IN')} · {ev.actor_type}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <div className="space-y-4">
            <Card padding="lg" className="space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Dedicated advisor
              </p>
              {advisor ? (
                <>
                  <div className="flex items-center gap-3">
                    <Avatar name={advisor.name} src={advisor.avatar_url ?? undefined} size="md" />
                    <div>
                      <p className="text-sm font-extrabold text-[var(--text-primary)]">{advisor.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {advisor.years_experience ? `${advisor.years_experience} yrs exp · ` : ''}
                        {(advisor.languages ?? ['English']).join(', ')}
                      </p>
                    </div>
                  </div>
                  {advisor.bio && <p className="text-xs text-[var(--text-secondary)]">{advisor.bio}</p>}
                  <Button type="button" size="sm" className="w-full" onClick={() => setTab('messages')}>
                    <MessageSquare className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Open chat
                  </Button>
                </>
              ) : (
                <div className="space-y-2">
                  <Badge tone="warning">Matching advisor</Badge>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Our desk is assigning a Pune advisor who matches your budget, language, and property type.
                  </p>
                </div>
              )}
            </Card>

            <Card padding="md" className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Buyer independence pledge
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Free for buyers. We never share your phone number with builders without consent, and rankings never use developer commission.
              </p>
            </Card>
          </div>
        </div>
      )}

      {tab === 'messages' && (
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">Advisor & AI Chat</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Real-time thread shared with your assigned advisor. AI replies never constitute legal or tax advice.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={sending}
              onClick={() => void sendMessage(true)}
            >
              Hand off to human advisor
            </Button>
          </div>

          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                No messages yet. Say hello to your advisor or ask a question about your shortlisted projects.
              </p>
            ) : (
              messages.map((m) => {
                const isBuyer = m.sender_type === 'buyer'
                const isAi = m.sender_type === 'ai'
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isBuyer ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-[var(--radius)] px-4 py-2.5 text-sm ${
                        isBuyer
                          ? 'bg-[#141414] text-white'
                          : isAi
                            ? 'border border-[var(--primary)]/25 bg-[#FFF1EC] text-[var(--text-primary)]'
                            : 'border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)]'
                      }`}
                    >
                      {isAi && (
                        <p className="mb-1 flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--primary)]">
                          <Bot className="h-3 w-3" aria-hidden="true" />
                          AI assistant — not legal or tax advice
                        </p>
                      )}
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                    <span className="mt-1 text-[11px] text-[var(--text-muted)]">
                      {isBuyer ? 'You' : isAi ? 'Propcinity AI' : advisor?.name ?? 'Advisor'} ·{' '}
                      {new Date(m.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                )
              })
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={askAi}
                onChange={(e) => setAskAi(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Also get an instant AI assistant summary (not legal or tax advice)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void sendMessage(false)
                  }
                }}
                placeholder="Write a message to your advisor..."
                aria-label="Case chat message"
                className="min-h-11 flex-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none"
              />
              <Button type="button" onClick={() => void sendMessage(false)} disabled={sending || !draft.trim()}>
                <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Send
              </Button>
            </div>
          </div>
        </Card>
      )}

      {tab === 'visits' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card padding="lg">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">Request a guided site visit</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Your advisor coordinates timing and accompanies you. We do not hand out your phone number to builder sales desks.
            </p>
            <form onSubmit={(e) => void scheduleVisit(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="visit-project" className="block text-xs font-bold text-[var(--text-primary)]">
                  Project name
                </label>
                <input
                  id="visit-project"
                  type="text"
                  required
                  value={visitProject}
                  onChange={(e) => setVisitProject(e.target.value)}
                  placeholder="e.g. Baner / Wakad shortlisted project"
                  className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="visit-date" className="block text-xs font-bold text-[var(--text-primary)]">
                    Preferred date
                  </label>
                  <input
                    id="visit-date"
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="visit-time" className="block text-xs font-bold text-[var(--text-primary)]">
                    Preferred slot
                  </label>
                  <select
                    id="visit-time"
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
                  >
                    <option value="10:30 AM">10:30 AM</option>
                    <option value="11:00 AM">11:00 AM</option>
                    <option value="2:30 PM">2:30 PM</option>
                    <option value="4:30 PM">4:30 PM</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="visit-notes" className="block text-xs font-bold text-[var(--text-primary)]">
                  Focus areas (optional)
                </label>
                <textarea
                  id="visit-notes"
                  rows={2}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  placeholder="e.g. Check sunlight, approach road width, sample flat carpet area"
                  className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm"
                />
              </div>
              <Button type="submit" disabled={schedulingVisit}>
                {schedulingVisit ? 'Submitting...' : 'Request guided visit'}
              </Button>
            </form>
          </Card>

          <Card padding="lg" className="space-y-3">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">Scheduled visits</h2>
            {events.filter((e) => e.kind === 'site_visit_requested').length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No site visits scheduled yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {events
                  .filter((e) => e.kind === 'site_visit_requested')
                  .map((ev) => (
                    <li key={ev.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] p-3 text-sm">
                      <p className="font-bold text-[var(--text-primary)]">
                        {(ev.payload?.project_name as string) || 'Shortlisted project'}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {(ev.payload?.preferred_date as string) || ''} · {(ev.payload?.preferred_time as string) || ''}
                      </p>
                    </li>
                  ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === 'verification' && (
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                Pre-Booking Verification Gate
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Every booking requires a human licensed advocate sign-off covering title, approvals, MahaRERA, agreement draft, and locality risks.
              </p>
            </div>
            <Badge tone="neutral">Human advocate sign-off required</Badge>
          </div>

          {verifications.length === 0 ? (
            <p className="rounded-[var(--radius-sm)] bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
              No verification report has been published yet. Ask your advisor in Messages to start verification once you pick your finalist project.
            </p>
          ) : (
            <div className="space-y-3">
              {verifications.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={v.status === 'green' ? 'success' : v.status === 'red' ? 'danger' : 'warning'}>
                        {v.status.toUpperCase()}
                      </Badge>
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {v.signed_off_at ? 'Signed off by licensed advocate' : 'Draft under legal review'}
                      </span>
                    </div>
                    {v.advocate_notes && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{v.advocate_notes}</p>
                    )}
                  </div>
                  {v.project_id && (
                    <Link
                      href={`/case/verification/${v.project_id}`}
                      className="inline-flex min-h-9 items-center rounded-[var(--radius-xs)] bg-[var(--primary)] px-3 text-xs font-bold text-white"
                    >
                      Open verification summary
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'documents' && (
        extraTabsContent?.documents ?? (
          <Card padding="lg" className="space-y-2">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">Document Vault</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Store your RERA certificates, cost sheets, sanction letters, and signed advocate verification summaries securely in one place.
            </p>
          </Card>
        )
      )}

      {tab === 'negotiation' && (
        extraTabsContent?.negotiation ?? (
          <Card padding="lg" className="space-y-2">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">Negotiation & Benchmark Tracker</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Track developer quotes against locality per-sq-ft medians and all-inclusive outlay before paying a booking token.
            </p>
          </Card>
        )
      )}

      {tab === 'loan' && (
        <Card padding="lg" className="space-y-3">
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            {caseRow.payment_mode === 'cash' ? 'Cash Payment Schedule' : 'Home Loan Readiness & Milestones'}
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {caseRow.payment_mode === 'cash'
              ? 'Plan milestone-linked disbursements, stamp duty (6-7%), registration, and GST reserves without over-committing liquidity.'
              : 'Keep your EMI comfort range, bank sanction checklist, and down-payment buffer aligned before signing the allotment letter.'}
          </p>
          <div>
            <Link
              href="/tools"
              className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] border border-[var(--border)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              Open EMI & Total Outlay Calculators
            </Link>
          </div>
        </Card>
      )}

      {tab === 'tracking' && (
        extraTabsContent?.tracking ?? (
          <Card padding="lg" className="space-y-2">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">Post-Booking Tracking & Snagging</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Once booked, track construction milestones, inspection snagging checklists, and handover readiness here.
            </p>
          </Card>
        )
      )}
    </div>
  )
}
