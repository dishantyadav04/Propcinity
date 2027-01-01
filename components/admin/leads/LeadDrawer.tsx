'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  CalendarClock,
  CalendarDays,
  Copy,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Target,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Drawer from '@/components/admin/ui/Drawer'
import StatusBadge from '@/components/admin/ui/StatusBadge'
import {
  ActivityIcon,
  DetailField,
  IntentBadge,
  SlaBadge,
} from '@/components/admin/leads/shared'
import QuickLog from '@/components/admin/leads/QuickLog'
import StatusDialog from '@/components/admin/leads/StatusDialog'
import type { StatusSubmit } from '@/components/admin/leads/StatusDialog'
import ConsultationDialog from '@/components/admin/leads/ConsultationDialog'
import type { ConsultationSubmit } from '@/components/admin/leads/ConsultationDialog'
import {
  CONSULTATION_CANCEL_LABELS,
  type ConsultationCancelReason,
} from '@/lib/lead-consultation'
import { adminFetch, getActingAs } from '@/lib/admin-fetch'
import {
  formatBudget,
  formatDate,
  formatDateTime,
  formatPhone,
  humanizeQualification,
  humanizeStatus,
} from '@/lib/lead-format'
import { relativeTime } from '@/lib/lead-sla'
import { formatIndianPrice } from '@/lib/utils'
import { formatINR } from '@/lib/finance-calculations'
import { VERDICT_LABELS } from '@/lib/compare-finance'
import { buildWhatsappUrl, WHATSAPP_TEMPLATES } from '@/lib/lead-templates'
import type { WhatsAppTemplateId } from '@/lib/lead-templates'
import { explainDbLeadScore } from '@/lib/lead-score-explain'
import { useBreadcrumbLabel } from '@/components/admin/BreadcrumbLabel'
import type {
  AdminLead,
  Advisor,
  LeadActivity,
  LeadActivityOutcome,
  LeadActivityType,
  LeadDetail,
} from '@/types/admin-lead'

type DetailResponse = {
  lead: AdminLead
  activities: LeadActivity[]
  related: AdminLead[]
}

type MutationResponse = {
  lead: AdminLead
  autoAdvanced?: boolean
  error?: string
}

const ACTIVITY_LABELS: Record<LeadActivityType, string> = {
  note: 'Note',
  call: 'Call',
  whatsapp: 'WhatsApp',
  email: 'Email',
  status_change: 'Status change',
  assignment: 'Assignment',
  follow_up: 'Follow-up',
  site_visit: 'Site visit',
  system: 'System',
  consultation_cancelled: 'Consultation cancelled',
  consultation_rescheduled: 'Consultation rescheduled',
}

const OUTCOME_LABELS: Record<LeadActivityOutcome, string> = {
  connected: 'Connected',
  no_answer: 'No answer',
  busy: 'Busy',
  wrong_number: 'Wrong number',
  callback_requested: 'Callback requested',
  not_interested: 'Not interested',
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function listValue(values: string[] | null): string {
  return values && values.length > 0 ? values.join(', ') : 'Not set'
}

export default function LeadDrawer({
  leadId,
  open,
  onClose,
  advisors,
  onChanged,
  onOpenRelated,
}: {
  leadId: string | null
  open: boolean
  onClose: () => void
  advisors: Advisor[]
  onChanged: () => void
  onOpenRelated: (id: string) => void
}) {
  const [detail, setDetail] = useState<LeadDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [statusOpen, setStatusOpen] = useState(false)
  const [consultationOpen, setConsultationOpen] = useState(false)
  const [consultationMode, setConsultationMode] = useState<'reschedule' | 'cancel'>('reschedule')
  const [template, setTemplate] = useState<WhatsAppTemplateId>('first_contact')

  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (!open) {
      setDetail(null)
      setStatusOpen(false)
      setConsultationOpen(false)
    }
  }

  const load = useCallback(async () => {
    if (!open || !leadId) return
    setLoading(true)
    setError('')
    try {
      const res = await adminFetch(`/api/admin/leads/${leadId}`)
      const data = await res.json().catch(() => null) as DetailResponse & { error?: string } | null
      if (!res.ok || !data?.lead) {
        setError(data?.error ?? 'Could not load this lead')
        return
      }
      setDetail({ ...data.lead, activities: data.activities ?? [], related: data.related ?? [] })
    } catch {
      setError('Could not load this lead')
    } finally {
      setLoading(false)
    }
  }, [open, leadId])

  useEffect(() => {
    if (!open || !leadId) return
    let active = true
    const run = async () => {
      await Promise.resolve()
      if (!active) return
      setLoading(true)
      setError('')
      try {
        const res = await adminFetch(`/api/admin/leads/${leadId}`)
        const data = await res.json().catch(() => null) as DetailResponse & { error?: string } | null
        if (!active) return
        if (!res.ok || !data?.lead) {
          setError(data?.error ?? 'Could not load this lead')
          return
        }
        setDetail({ ...data.lead, activities: data.activities ?? [], related: data.related ?? [] })
      } catch {
        if (active) setError('Could not load this lead')
      } finally {
        if (active) setLoading(false)
      }
    }
    void run()
    return () => { active = false }
  }, [open, leadId])

  useBreadcrumbLabel(open ? detail?.name ?? null : null)

  const lead = detail
  const advisorNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const advisor of advisors) map.set(advisor.id, advisor.name)
    return map
  }, [advisors])

  const actorName = useMemo(() => {
    const actingId = getActingAs()
    return (actingId ? advisorNames.get(actingId) : null)
      ?? lead?.advisors?.name
      ?? 'the Propcinity team'
  }, [advisorNames, lead?.advisors?.name])

  const explanation = useMemo(
    () => (lead ? explainDbLeadScore(lead) : null),
    [lead],
  )

  const whatsappHref = lead
    ? buildWhatsappUrl(
        {
          name: lead.name,
          phone: lead.phone,
          projects: lead.projects ? { name: lead.projects.name } : null,
          site_visit_at: lead.site_visit_at,
        },
        template,
        actorName,
      )
    : '#'

  const refresh = async () => {
    await load()
    onChanged()
  }

  const submitStatus = async (payload: StatusSubmit): Promise<string | null> => {
    if (!lead) return 'Lead not loaded'
    try {
      const res = await adminFetch(`/api/admin/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null) as MutationResponse | null
      if (!res.ok) return data?.error ?? 'Could not update status'
      toast.success(data?.autoAdvanced ? 'Status updated and lead contacted' : 'Status updated')
      await refresh()
      return null
    } catch {
      return 'Could not update status'
    }
  }

  const submitConsultation = async (payload: ConsultationSubmit): Promise<string | null> => {
    if (!lead) return 'Lead not loaded'
    try {
      const res = await adminFetch(`/api/admin/leads/${lead.id}/consultation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null) as { error?: string } | null
      if (!res.ok) return data?.error ?? 'Could not update the consultation'
      toast.success(payload.action === 'cancel' ? 'Consultation cancelled' : 'Consultation rescheduled')
      await refresh()
      return null
    } catch {
      return 'Could not update the consultation'
    }
  }

  const openConsultation = (mode: 'reschedule' | 'cancel') => {
    setConsultationMode(mode)
    setConsultationOpen(true)
  }

  const assign = async (value: string) => {
    if (!lead) return
    try {
      const res = await adminFetch(`/api/admin/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assigned_to: value || null }),
      })
      if (!res.ok) {
        toast.error('Could not reassign this lead')
        return
      }
      toast.success(value ? 'Lead assigned' : 'Lead unassigned')
      await refresh()
    } catch {
      toast.error('Could not reassign this lead')
    }
  }

  const copyPhone = async () => {
    if (!lead?.phone) return
    try {
      await navigator.clipboard.writeText(lead.phone)
      toast.success('Phone number copied')
    } catch {
      toast.error('Could not copy the phone number')
    }
  }

  const scrollToLog = () => {
    document.getElementById('lead-quick-log')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        title={lead?.name ?? 'Lead'}
        description={lead ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <span>{lead.booking_ref ? `Ref ${lead.booking_ref}` : 'No booking reference'}</span>
            <span aria-hidden="true">·</span>
            <span>{lead.projects?.name ?? 'Project not chosen'}</span>
          </span>
        ) : undefined}
        className="md:max-w-2xl"
        footer={lead ? (
          <div className="flex items-center gap-2">
            <a
              href={lead.phone ? `tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}` : undefined}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Call
            </a>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-strong)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </a>
            <Button variant="secondary" size="sm" className="min-h-11 flex-1" onClick={scrollToLog}>
              Log
            </Button>
            <Button size="sm" className="min-h-11 flex-1" onClick={() => setStatusOpen(true)}>
              Status
            </Button>
          </div>
        ) : undefined}
      >
        {loading && !lead ? (
          <div className="space-y-3" aria-busy="true" aria-live="polite">
            <div className="shimmer h-28 rounded-[var(--radius)]" />
            <div className="shimmer h-40 rounded-[var(--radius)]" />
            <div className="shimmer h-56 rounded-[var(--radius)]" />
          </div>
        ) : error && !lead ? (
          <div className="space-y-3 py-10 text-center">
            <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => void load()}>Try again</Button>
          </div>
        ) : lead && detail ? (
          <div className="space-y-4">
            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <IntentBadge intent={lead.intent_label} score={lead.intent_score} />
                <StatusBadge kind="lead" value={lead.status} />
                <SlaBadge lead={lead} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <a
                  href={lead.phone ? `tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}` : undefined}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  Call
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  WhatsApp
                </a>
                <a
                  href={lead.email ? `mailto:${lead.email}` : undefined}
                  aria-disabled={!lead.email}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] text-xs font-bold hover:border-[var(--primary)] ${lead.email ? 'text-[var(--text-primary)]' : 'pointer-events-none text-[var(--text-muted)] opacity-50'}`}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Email
                </a>
                <button
                  type="button"
                  onClick={copyPhone}
                  disabled={!lead.phone}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)] disabled:opacity-50"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy
                </button>
              </div>

              <dl className="mt-3 divide-y divide-[var(--border)]">
                <DetailField label="Phone" value={<a href={`tel:+91${(lead.phone ?? '').replace(/\D/g, '').slice(-10)}`} className="hover:text-[var(--primary)] hover:underline">{formatPhone(lead.phone)}</a>} />
                <DetailField label="Email" value={lead.email ?? 'Not provided'} />
                <DetailField label="Assigned to" value={(
                  <select
                    value={lead.assigned_to ?? ''}
                    onChange={(event) => void assign(event.target.value)}
                    aria-label="Assigned advisor"
                    className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                  >
                    <option value="">Unassigned</option>
                    {advisors.filter((advisor) => advisor.is_active).map((advisor) => (
                      <option key={advisor.id} value={advisor.id}>{advisor.name}</option>
                    ))}
                  </select>
                )} />
                <DetailField label="Next follow-up" value={formatDateTime(lead.next_follow_up_at)} />
                <DetailField label="Site visit" value={formatDateTime(lead.site_visit_at)} />
                {lead.closed_value != null && (
                  <DetailField label="Closed value" value={formatIndianPrice(lead.closed_value)} />
                )}
                <DetailField label="Created" value={formatDateTime(lead.created_at)} />
                <DetailField label="Source" value={humanizeQualification(lead.trigger_source)} />
              </dl>
            </section>

            {(lead.journey_stage === 'consultation_requested' || !!lead.site_visit_at || !!lead.cancelled_at) && (
              <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                    <CalendarClock className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    Consultation
                  </h3>
                  {lead.cancelled_at ? (
                    <Badge tone="danger">Cancelled</Badge>
                  ) : lead.site_visit_at ? (
                    <Badge tone="primary">Scheduled</Badge>
                  ) : null}
                </div>
                <dl className="mt-2 divide-y divide-[var(--border)]">
                  <DetailField label="Scheduled" value={formatDateTime(lead.site_visit_at)} />
                  <DetailField label="Reschedules" value={lead.reschedule_count ?? 0} />
                  {lead.cancelled_at && (
                    <DetailField
                      label="Cancelled"
                      value={`${formatDateTime(lead.cancelled_at)}${lead.cancel_reason ? ` · ${CONSULTATION_CANCEL_LABELS[lead.cancel_reason as ConsultationCancelReason] ?? lead.cancel_reason}` : ''}`}
                    />
                  )}
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => openConsultation('reschedule')}>
                    Reschedule
                  </Button>
                  {!lead.cancelled_at && (
                    <Button variant="secondary" size="sm" onClick={() => openConsultation('cancel')}>
                      Cancel consultation
                    </Button>
                  )}
                </div>
              </section>
            )}

            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <Target className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  Why this score
                </h3>
                {explanation && (
                  <span className="inline-flex items-center gap-1.5">
                    <Badge tone={explanation.label === 'hot' ? 'danger' : explanation.label === 'warm' ? 'warning' : 'primary'}>
                      {explanation.label}
                    </Badge>
                    <span className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">{explanation.score}</span>
                  </span>
                )}
              </div>
              {explanation && explanation.reasons.length > 0 ? (
                <ul className="mt-3 space-y-1.5">
                  {explanation.reasons.map((reason) => (
                    <li key={`${reason.label}-${reason.points}`} className="flex items-start justify-between gap-3 text-sm">
                      <span className="text-[var(--text-secondary)]">{reason.label}</span>
                      <span className="font-mono font-bold tabular-nums text-[var(--success)]">+{reason.points}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-muted)]">
                  Qualification answers are missing, so the score is based on the default profile.
                </p>
              )}
                {lead.finance_snapshot && (
                <p className="mt-3 border-t border-[var(--border)] pt-2 text-xs text-[var(--text-muted)]">
                  Buyer shared an optional finance summary ({VERDICT_LABELS[lead.finance_snapshot.verdict]} · {lead.finance_snapshot.emiToIncomeBand} EMI ratio). Shown for advisor context only (does not alter automated score).
                </p>
              )}
            </section>

            {(lead.requested_loan_amount || lead.loan_products?.banks?.name || lead.chosen_bank) && (
              <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <Landmark className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  Loan request
                </h3>
                <dl className="mt-2 divide-y divide-[var(--border)]">
                  {(lead.loan_products?.banks?.name || lead.chosen_bank) && (
                    <DetailField
                      label="Chosen bank"
                      value={lead.loan_products?.banks?.name ?? lead.chosen_bank}
                    />
                  )}
                  {lead.requested_loan_amount != null && (
                    <DetailField
                      label="Requested amount"
                      value={formatINR(lead.requested_loan_amount)}
                    />
                  )}
                </dl>
              </section>
            )}

            {lead.finance_snapshot && (
              <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                    <Landmark className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    Finance summary
                  </h3>
                  <Badge
                    tone={
                      lead.finance_snapshot.verdict === 'ready'
                        ? 'success'
                        : lead.finance_snapshot.verdict === 'tight'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {VERDICT_LABELS[lead.finance_snapshot.verdict]}
                  </Badge>
                </div>
                <dl className="mt-2 divide-y divide-[var(--border)]">
                  <DetailField label="Est. eligible loan" value={formatINR(lead.finance_snapshot.eligibleLoan)} />
                  <DetailField label="Est. cash needed" value={formatINR(lead.finance_snapshot.cashNeeded)} />
                  <DetailField label="EMI-to-income band" value={lead.finance_snapshot.emiToIncomeBand} />
                  <DetailField label="Employment" value={humanizeQualification(lead.finance_snapshot.employment)} />
                  <DetailField label="Credit band" value={humanizeQualification(lead.finance_snapshot.creditBand)} />
                  <DetailField
                    label="Assumed terms"
                    value={`${lead.finance_snapshot.ratePct}% for ${lead.finance_snapshot.tenureYears} yrs`}
                  />
                  <DetailField label="Computed at" value={formatDateTime(lead.finance_snapshot.computedAt)} />
                  {lead.finance_consent_at && (
                    <DetailField label="Consent given" value={formatDateTime(lead.finance_consent_at)} />
                  )}
                </dl>
              </section>
            )}

            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Buyer profile</h3>
              <dl className="mt-2 divide-y divide-[var(--border)]">
                <DetailField
                  label="Budget"
                  value={formatBudget(lead.budget_min, lead.budget_max, lead.is_open_budget ?? false)}
                />
                <DetailField label="Timeline" value={humanizeQualification(lead.timeline)} />
                <DetailField label="Budget ready" value={humanizeQualification(lead.budget_ready)} />
                <DetailField label="Finance" value={humanizeQualification(lead.finance_type)} />
                <DetailField label="Decision maker" value={humanizeQualification(lead.decision_maker)} />
                <DetailField label="Purpose" value={humanizeQualification(lead.purpose)} />
                <DetailField
                  label="Family joining"
                  value={lead.family_joining === null ? 'Not set' : lead.family_joining ? 'Yes' : 'No'}
                />
                <DetailField label="BHK" value={listValue(lead.bhk_types)} />
                <DetailField label="Locations" value={listValue(lead.sub_locations)} />
                <DetailField label="Property type" value={listValue(lead.property_type)} />
                <DetailField label="Preferences" value={listValue(lead.preferences)} />
                <DetailField label="City" value={lead.city ?? lead.projects?.city ?? 'Not set'} />
                <DetailField label="Project" value={lead.projects?.name ?? 'Not chosen'} />
                <DetailField
                  label="Project location"
                  value={lead.projects ? [lead.projects.location, lead.projects.city].filter(Boolean).join(', ') || 'Not set' : 'Not set'}
                />
              </dl>
              {lead.projects?.location && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {lead.projects.location}{lead.projects.city ? `, ${lead.projects.city}` : ''}
                </p>
              )}
            </section>

            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <MessageCircle className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  WhatsApp templates
                </h3>
                <select
                  value={template}
                  onChange={(event) => setTemplate(event.target.value as WhatsAppTemplateId)}
                  aria-label="WhatsApp template"
                  className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                >
                  {WHATSAPP_TEMPLATES.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </div>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius)] bg-[var(--primary-strong)] text-sm font-bold text-white hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Open in WhatsApp
              </a>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Opens WhatsApp with {lead.name.split(' ')[0] || 'the buyer'}&apos;s details filled in. Log the message afterwards to keep the timeline accurate.
              </p>
            </section>

            {detail.related.length > 0 && (
              <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <Building2 className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  Same phone number
                </h3>
                <ul className="mt-2 space-y-1">
                  {detail.related.map((related) => (
                    <li key={related.id}>
                      <button
                        type="button"
                        onClick={() => onOpenRelated(related.id)}
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-xs)] px-2 text-left text-sm hover:bg-[var(--surface-raised)]"
                      >
                        <span className="font-semibold text-[var(--text-primary)]">{related.name}</span>
                        <span className="text-xs text-[var(--text-muted)]">{formatDate(related.created_at)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <CalendarDays className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  Activity
                </h3>
                <span className="font-mono text-xs text-[var(--text-muted)]">{detail.activities.length} entries</span>
              </div>
              {detail.activities.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--text-muted)]">No activity yet. Log the first touch below.</p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {detail.activities.map((item) => (
                    <ActivityRow key={item.id} activity={item} advisorNames={advisorNames} />
                  ))}
                </ol>
              )}
            </section>

            <section id="lead-quick-log" className="scroll-mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <UserRound className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                Log activity
              </h3>
              <QuickLog lead={lead} onLogged={() => { void refresh() }} />
            </section>
          </div>
        ) : null}
      </Drawer>

      <StatusDialog
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        title="Update lead status"
        description={lead ? `${lead.name} · currently ${humanizeStatus(lead.status)}` : undefined}
        currentStatus={lead?.status}
        initialLostReason={lead?.lost_reason}
        initialSiteVisitAt={lead?.site_visit_at}
        initialClosedValue={lead?.closed_value}
        onSubmit={submitStatus}
      />

      {consultationOpen && (
        <ConsultationDialog
          onClose={() => setConsultationOpen(false)}
          initialSiteVisitAt={lead?.site_visit_at}
          initialMode={consultationMode}
          onSubmit={submitConsultation}
        />
      )}
    </>
  )
}

function ActivityRow({
  activity,
  advisorNames,
}: {
  activity: LeadActivity
  advisorNames: Map<string, string>
}) {
  const from = text(activity.meta.from)
  const to = text(activity.meta.to)
  const auto = activity.meta.auto === true
  let description = activity.body ?? ''
  if (activity.type === 'status_change' && (from || to)) {
    description = `${humanizeStatus(from || 'new')} to ${humanizeStatus(to || 'new')}${auto ? ' (automatic)' : ''}`
  }
  if (activity.type === 'assignment') {
    const fromName = from ? advisorNames.get(from) ?? 'Another advisor' : 'Unassigned'
    const toName = to ? advisorNames.get(to) ?? 'Another advisor' : 'Unassigned'
    description = `${fromName} to ${toName}`
  }
  if (activity.type === 'follow_up' && activity.meta.next) {
    description = `Next follow-up ${formatDateTime(String(activity.meta.next))}`
  }

  return (
    <li className="flex gap-3">
      <ActivityIcon type={activity.type} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            {ACTIVITY_LABELS[activity.type]}
          </p>
          <span className="text-xs text-[var(--text-muted)]">{relativeTime(activity.created_at)}</span>
          {activity.outcome && (
            <Badge tone="neutral">{OUTCOME_LABELS[activity.outcome]}</Badge>
          )}
        </div>
        {description && (
          <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{description}</p>
        )}
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          {activity.actor_name ?? 'Admin'} · {formatDateTime(activity.created_at)}
        </p>
      </div>
    </li>
  )
}
