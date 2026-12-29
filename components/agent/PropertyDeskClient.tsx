'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Building2,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Landmark,
  Loader2,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/admin/ui/Modal'
import { agentFetch } from '@/lib/agent-fetch'
import { useAgent } from '@/components/agent/AgentContext'
import { publicSiteUrl } from '@/lib/admin-host'
import { formatPhone } from '@/lib/lead-format'
import type { AdminLead, LeadActivity, LeadStatus } from '@/types/admin-lead'

type DeskTab = 'leads' | 'visits' | 'projects'
type LeadFilterPreset = 'all' | 'due' | 'uncontacted' | 'hot'

const STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'site_visit_scheduled', label: 'Site visit scheduled' },
  { value: 'site_visit_done', label: 'Site visit done' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'negotiating', label: 'Negotiating' },
  { value: 'closed_lost', label: 'Closed lost' },
]

type ShareProject = {
  id: string
  slug: string
  name: string
  builder_name: string | null
  location: string | null
  city: string | null
  rera_id: string | null
  rera_status: string | null
  possession_date: string | null
  construction_status: string | null
  bank_approvals: string[] | null
  brochure_url: string | null
}

export default function PropertyDeskClient() {
  const { agent, refresh: refreshSummary } = useAgent()
  const [tab, setTab] = useState<DeskTab>('leads')
  const [poolMode, setPoolMode] = useState<'mine' | 'unassigned'>('mine')
  const [preset, setPreset] = useState<LeadFilterPreset>('all')
  const [search, setSearch] = useState('')

  const [leads, setLeads] = useState<AdminLead[]>([])
  const [loadingLeads, setLoadingLeads] = useState(true)
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [selectedLead, setSelectedLead] = useState<AdminLead | null>(null)
  const [activities, setActivities] = useState<LeadActivity[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  // Activity form state
  const [actType, setActType] = useState<'call' | 'whatsapp' | 'note' | 'follow_up'>('call')
  const [actOutcome, setActOutcome] = useState<
    'connected' | 'no_answer' | 'callback_requested' | 'not_interested'
  >('connected')
  const [actBody, setActBody] = useState('')
  const [nextFollowUp, setNextFollowUp] = useState('')
  const [saving, setSaving] = useState(false)

  // Refer-to-loan modal state
  const [referOpen, setReferOpen] = useState(false)
  const [referAmount, setReferAmount] = useState('')
  const [referBank, setReferBank] = useState('')
  const [referNote, setReferNote] = useState('')
  const [referring, setReferring] = useState(false)

  // Share kit state
  const [projects, setProjects] = useState<ShareProject[]>([])
  const [projectSearch, setProjectSearch] = useState('')
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null)

  const canClaimPool = agent?.visibilityScope === 'team_pool'

  const fetchLeads = useCallback(async () => {
    const params = new URLSearchParams()
    if (poolMode === 'unassigned') params.set('pool', 'unassigned')
    if (search.trim()) params.set('search', search.trim())
    if (tab === 'visits') {
      params.set('status', 'site_visit_scheduled,site_visit_done')
    } else {
      if (preset === 'due') params.set('followUp', 'due')
      if (preset === 'uncontacted') params.set('uncontacted', '1')
      if (preset === 'hot') params.set('intent', 'hot')
    }
    const res = await agentFetch(`/api/agent/property/leads?${params.toString()}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load leads')
    return Array.isArray(data.leads) ? (data.leads as AdminLead[]) : []
  }, [poolMode, search, preset, tab])

  const loadLeads = useCallback(async () => {
    setLoadingLeads(true)
    try {
      setLeads(await fetchLeads())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load property leads')
    } finally {
      setLoadingLeads(false)
    }
  }, [fetchLeads])

  const loadLeadDetail = useCallback(async (id: string) => {
    setDetailLoading(true)
    try {
      const res = await agentFetch(`/api/agent/property/leads/${id}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load lead details')
      setSelectedLead(data.lead as AdminLead)
      setActivities(Array.isArray(data.activities) ? data.activities : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load lead detail')
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const fetchProjects = useCallback(async () => {
    const params = new URLSearchParams()
    if (projectSearch.trim()) params.set('q', projectSearch.trim())
    const qs = params.toString()
    const res = await agentFetch(`/api/agent/property/projects${qs ? `?${qs}` : ''}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load projects')
    return Array.isArray(data.projects) ? (data.projects as ShareProject[]) : []
  }, [projectSearch])

  useEffect(() => {
    let active = true
    if (tab === 'leads' || tab === 'visits') {
      void (async () => {
        try {
          const rows = await fetchLeads()
          if (active) setLeads(rows)
        } catch (err) {
          if (active) toast.error(err instanceof Error ? err.message : 'Failed to load property leads')
        } finally {
          if (active) setLoadingLeads(false)
        }
      })()
    } else if (tab === 'projects') {
      void (async () => {
        try {
          const rows = await fetchProjects()
          if (active) setProjects(rows)
        } catch (err) {
          if (active) toast.error(err instanceof Error ? err.message : 'Failed to load project catalog')
        } finally {
          if (active) setProjectsLoading(false)
        }
      })()
    }
    return () => {
      active = false
    }
  }, [tab, fetchLeads, fetchProjects])

  const selectLead = (lead: AdminLead) => {
    setSelectedLeadId(lead.id)
    setSelectedLead(lead)
    void loadLeadDetail(lead.id)
  }

  const claimLead = async (id: string) => {
    setSaving(true)
    try {
      const res = await agentFetch(`/api/agent/property/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claim: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not claim lead')
      toast.success('Lead claimed to your queue')
      await Promise.all([loadLeads(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to claim lead')
    } finally {
      setSaving(false)
    }
  }

  const updateLeadStatus = async (status: LeadStatus) => {
    if (!selectedLead) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = { status }
      if (status === 'closed_lost') payload.lost_reason = 'other'
      if (status === 'site_visit_scheduled') {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        payload.site_visit_at = nextFollowUp ? new Date(nextFollowUp).toISOString() : tomorrow
      }
      const res = await agentFetch(`/api/agent/property/leads/${selectedLead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update status')
      toast.success(`Stage updated to ${status.replace(/_/g, ' ')}`)
      await Promise.all([loadLeadDetail(selectedLead.id), loadLeads(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update status')
    } finally {
      setSaving(false)
    }
  }

  const submitActivity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLead) return
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        type: actType,
        body: actBody.trim() || undefined,
      }
      if (actType === 'call' || actType === 'whatsapp') payload.outcome = actOutcome
      if (nextFollowUp) payload.nextFollowUpAt = new Date(nextFollowUp).toISOString()

      const res = await agentFetch(`/api/agent/property/leads/${selectedLead.id}/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to log activity')
      toast.success('Activity logged')
      setActBody('')
      setNextFollowUp('')
      await Promise.all([loadLeadDetail(selectedLead.id), loadLeads(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log activity')
    } finally {
      setSaving(false)
    }
  }

  const submitLoanReferral = async () => {
    if (!selectedLead) return
    setReferring(true)
    try {
      const amountNum = Number(referAmount)
      const res = await agentFetch(`/api/agent/property/leads/${selectedLead.id}/refer-loan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedLoanAmount: amountNum > 0 ? Math.round(amountNum) : undefined,
          chosenBank: referBank.trim() || undefined,
          note: referNote.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not refer to Loan Desk')
      toast.success(`Referred to Loan Desk (Ref ${data.bookingRef})`)
      setReferOpen(false)
      setReferAmount('')
      setReferBank('')
      setReferNote('')
      await loadLeadDetail(selectedLead.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Referral failed')
    } finally {
      setReferring(false)
    }
  }

  const copyProjectLink = async (slug: string) => {
    const url = publicSiteUrl(`/projects/${slug}`)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedSlug(slug)
      toast.success('Project link copied')
      setTimeout(() => setCopiedSlug(null), 2000)
    } catch {
      toast.error('Could not copy link')
    }
  }

  return (
    <div className="max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Property Desk
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Work assigned buyer leads, manage site visits, share verified projects, and refer loan inquiries.
          </p>
        </div>

        {canClaimPool && tab !== 'projects' && (
          <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPoolMode('mine')}
              className={`rounded-[calc(var(--radius-xs)-2px)] px-3 py-1.5 transition-colors ${
                poolMode === 'mine'
                  ? 'bg-[var(--primary-strong)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              My leads
            </button>
            <button
              type="button"
              onClick={() => setPoolMode('unassigned')}
              className={`rounded-[calc(var(--radius-xs)-2px)] px-3 py-1.5 transition-colors ${
                poolMode === 'unassigned'
                  ? 'bg-[var(--primary-strong)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Unassigned pool
            </button>
          </div>
        )}
      </div>

      {/* Desk Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {(
          [
            { id: 'leads', label: 'Property Leads', icon: MessageSquare },
            { id: 'visits', label: 'Site Visits', icon: CalendarClock },
            { id: 'projects', label: 'Project Share Kit', icon: Building2 },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-2 rounded-[var(--radius-xs)] px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === item.id
                ? 'bg-[var(--surface-dark)] text-white'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {item.label}
          </button>
        ))}
      </div>

      {/* TABS 1 & 2: Property Leads / Site Visits */}
      {(tab === 'leads' || tab === 'visits') && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buyer name, phone, or booking ref..."
                className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {tab === 'leads' &&
                (
                  [
                    { id: 'all', label: 'All active' },
                    { id: 'due', label: 'Due today / Overdue' },
                    { id: 'uncontacted', label: 'Uncontacted' },
                    { id: 'hot', label: 'Hot intent' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPreset(f.id)}
                    className={`rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      preset === f.id
                        ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
                        : 'border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => void loadLeads()}
                className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
            <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {loadingLeads ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading property leads...
                </div>
              ) : leads.length === 0 ? (
                <div className="py-16 text-center">
                  <Building2 className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
                  <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                    {poolMode === 'unassigned'
                      ? 'No unassigned property leads'
                      : 'No matching property leads'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Assigned buyer inquiries and site visit bookings appear here.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
                    <tr>
                      {['Buyer', 'Project / Interest', 'Intent', 'Stage', 'Action'].map((h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {leads.map((lead) => (
                      <tr
                        key={lead.id}
                        className={
                          selectedLeadId === lead.id
                            ? 'bg-[var(--primary-light)]/35'
                            : 'hover:bg-[var(--surface-raised)]/40'
                        }
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--text-primary)]">{lead.name}</p>
                          <p className="font-mono text-xs text-[var(--text-secondary)]">
                            {formatPhone(lead.phone)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {lead.projects?.name ?? 'General consultation'}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {lead.projects?.location ??
                              lead.sub_locations?.join(', ') ??
                              lead.city ??
                              'Pune'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-semibold capitalize ${
                              lead.intent_label === 'hot'
                                ? 'bg-[var(--danger-light)] text-[var(--danger)]'
                                : lead.intent_label === 'warm'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {lead.intent_label ?? 'new'}
                            {lead.intent_score != null ? ` · ${lead.intent_score}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium capitalize text-[var(--text-secondary)]">
                          {lead.status.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-3">
                          {poolMode === 'unassigned' ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void claimLead(lead.id)}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00]"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Claim
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => selectLead(lead)}
                              className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                            >
                              Open
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Right Lead Detail Drawer */}
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
              {!selectedLead ? (
                <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
                  <MessageSquare className="h-8 w-8 text-[var(--text-muted)]" />
                  <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                    Select a buyer lead
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Inspect requirements, log calls/WhatsApp, update stage, or refer to the Loan Desk.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="border-b border-[var(--border)] pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-[var(--text-primary)]">
                          {selectedLead.name}
                        </p>
                        <p className="font-mono text-xs text-[var(--text-secondary)]">
                          {formatPhone(selectedLead.phone)}
                        </p>
                        {selectedLead.booking_ref && (
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                            Ref {selectedLead.booking_ref}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {selectedLead.phone && (
                          <a
                            href={`tel:+91${selectedLead.phone.replace(/\D/g, '').slice(-10)}`}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            Call
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setReferOpen(true)}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2.5 py-1.5 text-xs font-semibold text-[var(--primary-strong)] hover:opacity-90"
                          title="Send buyer to Loan Desk"
                        >
                          <Landmark className="h-3.5 w-3.5" />
                          Refer Loan
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-3 text-xs">
                      <div>
                        <span className="text-[var(--text-muted)]">Timeline</span>
                        <p className="font-medium capitalize text-[var(--text-primary)]">
                          {selectedLead.timeline?.replace(/_/g, ' ') ?? '--'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Finance</span>
                        <p className="font-medium capitalize text-[var(--text-primary)]">
                          {selectedLead.finance_type?.replace(/_/g, ' ') ?? '--'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">BHK / Config</span>
                        <p className="font-medium text-[var(--text-primary)]">
                          {selectedLead.bhk_types?.join(', ') || '--'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Project</span>
                        <p className="truncate font-medium text-[var(--text-primary)]">
                          {selectedLead.projects?.name ?? 'General'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Quick Stage Switcher */}
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Pipeline stage
                    <select
                      value={selectedLead.status}
                      disabled={saving}
                      onChange={(e) => void updateLeadStatus(e.target.value as LeadStatus)}
                      className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Activity Logger */}
                  <form onSubmit={submitActivity} className="space-y-2.5 border-t border-[var(--border)] pt-3">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={actType}
                        onChange={(e) =>
                          setActType(e.target.value as 'call' | 'whatsapp' | 'note' | 'follow_up')
                        }
                        className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <option value="call">Log Call</option>
                        <option value="whatsapp">Log WhatsApp</option>
                        <option value="note">Add Note</option>
                        <option value="follow_up">Schedule Follow-up</option>
                      </select>
                      {(actType === 'call' || actType === 'whatsapp') && (
                        <select
                          value={actOutcome}
                          onChange={(e) =>
                            setActOutcome(
                              e.target.value as
                                | 'connected'
                                | 'no_answer'
                                | 'callback_requested'
                                | 'not_interested',
                            )
                          }
                          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                        >
                          <option value="connected">Connected</option>
                          <option value="no_answer">No answer</option>
                          <option value="callback_requested">Callback requested</option>
                          <option value="not_interested">Not interested</option>
                        </select>
                      )}
                    </div>

                    <textarea
                      rows={2}
                      value={actBody}
                      onChange={(e) => setActBody(e.target.value)}
                      placeholder="Summary of call, budget feedback, or site visit notes..."
                      className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />

                    <label className="block text-[11px] font-semibold text-[var(--text-muted)]">
                      Next follow-up (optional)
                      <input
                        type="datetime-local"
                        value={nextFollowUp}
                        onChange={(e) => setNextFollowUp(e.target.value)}
                        className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={saving}
                      className="flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] py-2 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Save activity
                    </button>
                  </form>

                  {/* Timeline */}
                  <div className="border-t border-[var(--border)] pt-3">
                    <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                      Activity history
                    </p>
                    {detailLoading ? (
                      <p className="text-xs text-[var(--text-muted)]">Loading timeline...</p>
                    ) : activities.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No activities logged yet.</p>
                    ) : (
                      <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                        {activities.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold capitalize text-[var(--text-primary)]">
                                {a.type.replace(/_/g, ' ')}
                                {a.outcome ? ` · ${a.outcome.replace(/_/g, ' ')}` : ''}
                              </span>
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {new Date(a.created_at).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                })}
                              </span>
                            </div>
                            {a.body && (
                              <p className="mt-1 text-[var(--text-secondary)]">{a.body}</p>
                            )}
                            {a.actor_name && (
                              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                                by {a.actor_name}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Project Share Kit */}
      {tab === 'projects' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Search projects by name, builder, or locality..."
              className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
            />
          </div>

          {projectsLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading published projects...
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="space-y-2">
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">{p.name}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {p.builder_name ? `${p.builder_name} · ` : ''}
                        {p.location ?? p.city ?? 'Pune'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {p.rera_id && (
                        <span className="rounded bg-[var(--surface-raised)] px-2 py-0.5 font-mono text-[var(--text-secondary)]">
                          RERA: {p.rera_id}
                        </span>
                      )}
                      {p.possession_date && (
                        <span className="rounded bg-[var(--surface-raised)] px-2 py-0.5 text-[var(--text-secondary)]">
                          Possession: {p.possession_date}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[var(--border)] pt-3">
                    <button
                      type="button"
                      onClick={() => void copyProjectLink(p.slug)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                    >
                      {copiedSlug === p.slug ? (
                        <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedSlug === p.slug ? 'Copied' : 'Copy link'}
                    </button>
                    <a
                      href={publicSiteUrl(`/projects/${p.slug}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:opacity-80"
                    >
                      View
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Refer to Loan Desk Modal */}
      <Modal
        open={referOpen}
        onClose={() => !referring && setReferOpen(false)}
        title="Refer Buyer to Loan Desk"
        description={
          selectedLead
            ? `Creates a linked loan callback lead for ${selectedLead.name} so the Loan Desk picks it up immediately.`
            : undefined
        }
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setReferOpen(false)}
              disabled={referring}
              className="h-10 rounded-[var(--radius-sm)] border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitLoanReferral()}
              disabled={referring}
              className="h-10 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {referring ? 'Referring...' : 'Send to Loan Desk'}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Approximate loan amount (Rs, optional)
            <input
              type="number"
              min={100000}
              step={100000}
              value={referAmount}
              onChange={(e) => setReferAmount(e.target.value)}
              placeholder="e.g. 7500000"
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Preferred bank (optional)
            <input
              value={referBank}
              onChange={(e) => setReferBank(e.target.value)}
              placeholder="e.g. HDFC Bank, SBI"
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Context for Loan Agent (optional)
            <textarea
              rows={3}
              value={referNote}
              onChange={(e) => setReferNote(e.target.value)}
              placeholder="Salaried buyer, finalizing 3 BHK, wants pre-approval before token..."
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>
      </Modal>
    </div>
  )
}
