'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Landmark,
  LayoutGrid,
  List,
  Loader2,
  MessageCircle,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/admin/ui/Modal'
import LeadBoard from '@/components/admin/leads/LeadBoard'
import StatusDialog, { type StatusSubmit } from '@/components/admin/leads/StatusDialog'
import {
  ActivityIcon,
  AdvisorAvatar,
  DetailField,
  IntentBadge,
  SlaBadge,
} from '@/components/admin/leads/shared'
import {
  CrmSlideOver,
  CrmTableSkeleton,
  FollowUpPresets,
  StageStepper,
} from '@/components/agent/CrmPrimitives'
import { agentFetch } from '@/lib/agent-fetch'
import { useAgent } from '@/components/agent/AgentContext'
import { publicSiteUrl } from '@/lib/admin-host'
import { formatBudget, formatPhone, isOverdue } from '@/lib/lead-format'
import { relativeTime } from '@/lib/lead-sla'
import {
  WHATSAPP_TEMPLATES,
  buildWhatsappUrl,
  type WhatsAppTemplateId,
} from '@/lib/lead-templates'
import type { AdminLead, LeadActivity, LeadStatus } from '@/types/admin-lead'

type DeskTab = 'leads' | 'visits' | 'projects'
type LeadFilterPreset = 'all' | 'due' | 'uncontacted' | 'hot'
type ViewMode = 'list' | 'board'
type DrawerTab = 'activity' | 'profile'

const PIPELINE_STAGES: ReadonlyArray<{ value: LeadStatus; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'site_visit_scheduled', label: 'Visit scheduled' },
  { value: 'site_visit_done', label: 'Visit done' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'negotiating', label: 'Negotiating' },
]

const MODAL_STATUSES = new Set<LeadStatus>([
  'site_visit_scheduled',
  'closed_won',
  'closed_lost',
  'rejected',
])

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
  const searchParams = useSearchParams()
  const initialTab = (searchParams?.get('tab') as DeskTab | null) || 'leads'
  const initialPreset = (searchParams?.get('preset') as LeadFilterPreset | null) || 'all'
  const initialStatus = searchParams?.get('status') || ''
  const initialLeadId = searchParams?.get('lead') || null

  const { agent, refresh: refreshSummary } = useAgent()
  const searchRef = useRef<HTMLInputElement>(null)

  const [tab, setTab] = useState<DeskTab>(
    initialTab === 'visits' || initialTab === 'projects' ? initialTab : 'leads',
  )
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [poolMode, setPoolMode] = useState<'mine' | 'unassigned'>('mine')
  const [preset, setPreset] = useState<LeadFilterPreset>(
    initialPreset === 'due' || initialPreset === 'uncontacted' || initialPreset === 'hot'
      ? initialPreset
      : 'all',
  )
  const [stageFilter, setStageFilter] = useState<string>(initialStatus)
  const [search, setSearch] = useState('')

  const [leads, setLeads] = useState<AdminLead[]>([])
  const [loadingLeads, setLoadingLeads] = useState(true)

  // Slide-over drawer state
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(initialLeadId)
  const [selectedLead, setSelectedLead] = useState<AdminLead | null>(null)
  const [activities, setActivities] = useState<LeadActivity[]>([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('activity')
  const [waMenuOpen, setWaMenuOpen] = useState(false)

  // Pending stage change requiring modal (visit date / closed won value / lost reason)
  const [statusDialogLead, setStatusDialogLead] = useState<{
    lead: AdminLead
    targetStatus: LeadStatus
  } | null>(null)

  // Activity form state
  const [actType, setActType] = useState<'call' | 'whatsapp' | 'email' | 'note' | 'follow_up'>('call')
  const [actOutcome, setActOutcome] = useState<
    'connected' | 'no_answer' | 'busy' | 'callback_requested' | 'not_interested'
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
      if (stageFilter) params.set('status', stageFilter)
      if (preset === 'due') params.set('followUp', 'due')
      if (preset === 'uncontacted') params.set('uncontacted', '1')
      if (preset === 'hot') params.set('intent', 'hot')
    }
    params.set('pageSize', viewMode === 'board' ? '25' : '25')
    const res = await agentFetch(`/api/agent/property/leads?${params.toString()}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load leads')
    return Array.isArray(data.leads) ? (data.leads as AdminLead[]) : []
  }, [poolMode, search, preset, stageFilter, tab, viewMode])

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

  const fetchLeadDetail = useCallback(async (id: string) => {
    const res = await agentFetch(`/api/agent/property/leads/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load lead details')
    return {
      lead: data.lead as AdminLead,
      activities: Array.isArray(data.activities) ? (data.activities as LeadActivity[]) : [],
    }
  }, [])

  const loadLeadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true)
      try {
        const res = await fetchLeadDetail(id)
        setSelectedLead(res.lead)
        setActivities(res.activities)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load lead detail')
      } finally {
        setDetailLoading(false)
      }
    },
    [fetchLeadDetail],
  )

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

  // Load lead detail if opened via deep link (?lead=...)
  useEffect(() => {
    if (!selectedLeadId) return
    let active = true
    void (async () => {
      try {
        const res = await fetchLeadDetail(selectedLeadId)
        if (!active) return
        setSelectedLead(res.lead)
        setActivities(res.activities)
      } catch (err) {
        if (active) toast.error(err instanceof Error ? err.message : 'Failed to load lead detail')
      } finally {
        if (active) setDetailLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [selectedLeadId, fetchLeadDetail])

  // CRM Keyboard shortcuts: '/' search, 'b' toggle List/Board
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key === 'b' && tab === 'leads') {
        event.preventDefault()
        setViewMode((prev) => (prev === 'list' ? 'board' : 'list'))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [tab])

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const lead of leads) {
      counts[lead.status] = (counts[lead.status] ?? 0) + 1
    }
    return counts
  }, [leads])

  const openLead = (lead: AdminLead) => {
    setSelectedLeadId(lead.id)
    setSelectedLead(lead)
    setDrawerTab('activity')
    setWaMenuOpen(false)
    setDetailLoading(true)
  }

  const closeDrawer = () => {
    setSelectedLeadId(null)
    setSelectedLead(null)
    setActivities([])
    setWaMenuOpen(false)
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
      toast.success('Lead claimed to your pipeline')
      await Promise.all([loadLeads(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to claim lead')
    } finally {
      setSaving(false)
    }
  }

  const patchLeadStatus = async (
    lead: AdminLead,
    payload: {
      status: LeadStatus
      lost_reason?: string | null
      site_visit_at?: string | null
      closed_value?: number | null
    },
  ): Promise<string | null> => {
    setSaving(true)
    try {
      const res = await agentFetch(`/api/agent/property/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = data.error || 'Could not update stage'
        toast.error(msg)
        return msg
      }
      toast.success(`Moved ${lead.name} to ${payload.status.replace(/_/g, ' ')}`)
      await Promise.all([
        selectedLeadId === lead.id ? loadLeadDetail(lead.id) : Promise.resolve(),
        loadLeads(),
        refreshSummary(),
      ])
      return null
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update stage'
      toast.error(msg)
      return msg
    } finally {
      setSaving(false)
    }
  }

  const handleStageTransition = (lead: AdminLead, targetStatus: LeadStatus) => {
    if (lead.status === targetStatus) return
    if (MODAL_STATUSES.has(targetStatus)) {
      setStatusDialogLead({ lead, targetStatus })
      return
    }
    void patchLeadStatus(lead, { status: targetStatus })
  }

  const handleStatusDialogSubmit = async (submit: StatusSubmit): Promise<string | null> => {
    if (!statusDialogLead) return 'No lead selected'
    return patchLeadStatus(statusDialogLead.lead, {
      status: submit.status,
      lost_reason: submit.lost_reason,
      site_visit_at: submit.site_visit_at,
      closed_value: submit.closed_value,
    })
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
      toast.success(data.autoAdvanced ? 'Activity logged · stage advanced to Contacted' : 'Activity logged')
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

  const openWhatsappTemplate = (lead: AdminLead, templateId: WhatsAppTemplateId) => {
    const url = buildWhatsappUrl(lead, templateId, agent?.name ?? 'Propcinity')
    window.open(url, '_blank', 'noopener,noreferrer')
    setWaMenuOpen(false)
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
    <div className="max-w-7xl space-y-4">
      {/* Top CRM Header Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Property CRM
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{leads.length}</span>{' '}
            lead{leads.length === 1 ? '' : 's'} shown · Track SLAs, drag stages on the pipeline board, and log calls or WhatsApp templates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          {tab === 'leads' && poolMode === 'mine' && (
            <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-[calc(var(--radius-xs)-2px)] px-2.5 py-1.5 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[var(--surface-dark)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 rounded-[calc(var(--radius-xs)-2px)] px-2.5 py-1.5 transition-colors ${
                  viewMode === 'board'
                    ? 'bg-[var(--surface-dark)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Pipeline
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Primary Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] pb-3">
        {(
          [
            { id: 'leads', label: 'Leads Pipeline', icon: MessageSquare },
            { id: 'visits', label: 'Site Visits', icon: CalendarClock },
            { id: 'projects', label: 'Project Share Kit', icon: Building2 },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] px-3 py-1.5 text-xs font-semibold transition-colors ${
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

      {/* TABS 1 & 2: Leads CRM / Site Visits */}
      {(tab === 'leads' || tab === 'visits') && (
        <div className="space-y-4">
          {/* Interactive Pipeline Stage Ribbon (List Mode) */}
          {tab === 'leads' && viewMode === 'list' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setStageFilter('')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  stageFilter === ''
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All stages
              </button>
              {PIPELINE_STAGES.map((stage) => {
                const active = stageFilter === stage.value
                const count = stageCounts[stage.value] ?? 0
                return (
                  <button
                    key={stage.value}
                    type="button"
                    onClick={() => setStageFilter(active ? '' : stage.value)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{stage.label}</span>
                    {count > 0 && (
                      <span className="rounded bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)]">
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Filter & Search Toolbar */}
          <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buyer name, phone, email, or ref... (press /)"
                className="h-9 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] py-1.5 pl-9 pr-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {tab === 'leads' &&
                (
                  [
                    { id: 'all', label: 'All active' },
                    { id: 'due', label: 'Due / Overdue' },
                    { id: 'uncontacted', label: 'Uncontacted' },
                    { id: 'hot', label: 'Hot intent' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPreset(f.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      preset === f.id
                        ? 'bg-[var(--primary-strong)] text-white'
                        : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => void loadLeads()}
                className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          {/* Board View vs List Table */}
          {tab === 'leads' && viewMode === 'board' && poolMode === 'mine' ? (
            loadingLeads ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="shimmer h-64 rounded-[var(--radius)]" />
                ))}
              </div>
            ) : (
              <LeadBoard
                leads={leads}
                onOpen={openLead}
                onMove={handleStageTransition}
              />
            )
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {loadingLeads ? (
                <CrmTableSkeleton rows={6} />
              ) : leads.length === 0 ? (
                <div className="py-16 text-center">
                  <Building2 className="mx-auto h-9 w-9 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                    {poolMode === 'unassigned'
                      ? 'No unassigned property leads in pool'
                      : 'No property leads match these filters'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Try clearing a stage or preset filter, or check the unassigned pool if enabled.
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[58rem] text-left text-sm">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]/60">
                    <tr>
                      {[
                        'Lead',
                        'Project / Requirement',
                        'Intent',
                        'First-Contact SLA',
                        'Stage',
                        'Next Follow-up',
                        'Quick Actions',
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {leads.map((lead) => {
                      const overdue = isOverdue(lead.next_follow_up_at)
                      return (
                        <tr
                          key={lead.id}
                          onClick={() => poolMode === 'mine' && openLead(lead)}
                          className={`transition-colors ${
                            poolMode === 'mine' ? 'cursor-pointer' : ''
                          } ${
                            selectedLeadId === lead.id
                              ? 'bg-[var(--primary-light)]/35'
                              : 'hover:bg-[var(--surface-raised)]/40'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <AdvisorAvatar name={lead.name} />
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[var(--text-primary)]">
                                  {lead.name}
                                </p>
                                <p className="font-mono text-xs text-[var(--text-secondary)]">
                                  {formatPhone(lead.phone)}
                                </p>
                              </div>
                            </div>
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
                              {lead.bhk_types && lead.bhk_types.length > 0
                                ? ` · ${lead.bhk_types.join(', ')}`
                                : ''}
                            </p>
                          </td>

                          <td className="px-4 py-3">
                            <IntentBadge intent={lead.intent_label} score={lead.intent_score} />
                          </td>

                          <td className="px-4 py-3">
                            <SlaBadge lead={lead} />
                          </td>

                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold capitalize text-[var(--text-primary)]">
                              {lead.status.replace(/_/g, ' ')}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <span
                              className={
                                overdue
                                  ? 'font-semibold text-[var(--danger)]'
                                  : 'text-[var(--text-secondary)]'
                              }
                            >
                              {relativeTime(lead.next_follow_up_at)}
                            </span>
                          </td>

                          <td
                            className="px-4 py-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {poolMode === 'unassigned' ? (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void claimLead(lead.id)}
                                className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00]"
                              >
                                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                Claim
                              </button>
                            ) : (
                              <div className="flex items-center gap-1">
                                {lead.phone && (
                                  <>
                                    <a
                                      href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
                                      aria-label={`Call ${lead.name}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                    >
                                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => openWhatsappTemplate(lead, 'first_contact')}
                                      aria-label={`WhatsApp ${lead.name}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--success)] hover:border-[var(--success)]/50"
                                    >
                                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openLead(lead)}
                                  className="inline-flex h-8 items-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                                >
                                  Open
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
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
              className="h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
            />
          </div>

          {projectsLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="shimmer h-40 rounded-[var(--radius)]" />
              ))}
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
                        <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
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
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full-Height CRM Lead Slide-Over Drawer */}
      <CrmSlideOver
        open={Boolean(selectedLead)}
        onClose={closeDrawer}
        title={
          selectedLead && (
            <div className="flex flex-wrap items-center gap-2">
              <span>{selectedLead.name}</span>
              <IntentBadge
                intent={selectedLead.intent_label}
                score={selectedLead.intent_score}
              />
            </div>
          )
        }
        subtitle={
          selectedLead && (
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono">{formatPhone(selectedLead.phone)}</span>
              {selectedLead.booking_ref && (
                <>
                  <span>·</span>
                  <span className="font-mono">Ref {selectedLead.booking_ref}</span>
                </>
              )}
              <span>·</span>
              <span>{selectedLead.projects?.name ?? 'General consultation'}</span>
            </span>
          )
        }
        headerActions={
          selectedLead && (
            <>
              {selectedLead.phone && (
                <a
                  href={`tel:+91${selectedLead.phone.replace(/\D/g, '').slice(-10)}`}
                  className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  Call
                </a>
              )}
              {selectedLead.phone && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setWaMenuOpen((v) => !v)}
                    className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/40 bg-[var(--success-light)] px-2.5 text-xs font-semibold text-[var(--success)]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    WhatsApp
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                  {waMenuOpen && (
                    <div className="absolute right-0 top-9 z-30 w-56 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] py-1 shadow-[var(--shadow-lg)]">
                      {WHATSAPP_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => openWhatsappTemplate(selectedLead, tpl.id)}
                          className="block w-full px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => setReferOpen(true)}
                className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2.5 text-xs font-semibold text-[var(--primary-strong)] hover:opacity-90"
              >
                <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                Refer Loan
              </button>
            </>
          )
        }
      >
        {selectedLead && (
          <div className="space-y-5">
            {/* Stage Path Stepper + Close Controls */}
            <div className="space-y-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">Deal Stage</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleStageTransition(selectedLead, 'closed_won')}
                    className="rounded-[var(--radius-xs)] border border-[var(--success)]/40 bg-[var(--success-light)] px-2 py-1 text-[11px] font-semibold text-[var(--success)]"
                  >
                    Mark Won
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleStageTransition(selectedLead, 'closed_lost')}
                    className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)]"
                  >
                    Mark Lost
                  </button>
                </div>
              </div>
              <StageStepper
                stages={PIPELINE_STAGES}
                current={selectedLead.status}
                disabled={saving}
                onSelect={(next) => handleStageTransition(selectedLead, next)}
              />
            </div>

            {/* Drawer Sub-Tabs */}
            <div className="flex gap-1 border-b border-[var(--border)] pb-2">
              {(
                [
                  { id: 'activity', label: `Activity & Log (${activities.length})` },
                  { id: 'profile', label: 'Buyer Requirements' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDrawerTab(t.id)}
                  className={`rounded-[var(--radius-xs)] px-3 py-1.5 text-xs font-semibold transition-colors ${
                    drawerTab === t.id
                      ? 'bg-[var(--surface-dark)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {drawerTab === 'activity' ? (
              <div className="space-y-5">
                {/* Activity Composer */}
                <form
                  onSubmit={submitActivity}
                  className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/30 p-4"
                >
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'call', label: 'Call' },
                        { id: 'whatsapp', label: 'WhatsApp' },
                        { id: 'email', label: 'Email' },
                        { id: 'note', label: 'Note' },
                        { id: 'follow_up', label: 'Follow-up' },
                      ] as const
                    ).map((kind) => (
                      <button
                        key={kind.id}
                        type="button"
                        onClick={() => setActType(kind.id)}
                        className={`rounded-[var(--radius-xs)] px-2.5 py-1 text-xs font-semibold transition-colors ${
                          actType === kind.id
                            ? 'bg-[var(--primary-strong)] text-white'
                            : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {kind.label}
                      </button>
                    ))}
                  </div>

                  {(actType === 'call' || actType === 'whatsapp') && (
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'connected', label: 'Connected' },
                          { id: 'no_answer', label: 'No answer' },
                          { id: 'busy', label: 'Busy' },
                          { id: 'callback_requested', label: 'Callback requested' },
                          { id: 'not_interested', label: 'Not interested' },
                        ] as const
                      ).map((out) => (
                        <button
                          key={out.id}
                          type="button"
                          onClick={() => setActOutcome(out.id)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            actOutcome === out.id
                              ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--surface)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {out.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={actBody}
                    onChange={(e) => setActBody(e.target.value)}
                    placeholder="Log conversation summary, buyer objections, budget feedback, or site visit notes..."
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        Next follow-up
                      </span>
                      <FollowUpPresets onPick={setNextFollowUp} />
                    </div>
                    <input
                      type="datetime-local"
                      value={nextFollowUp}
                      onChange={(e) => setNextFollowUp(e.target.value)}
                      className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Save activity
                    </button>
                  </div>
                </form>

                {/* Activity Timeline */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Timeline
                  </h3>
                  {detailLoading ? (
                    <CrmTableSkeleton rows={3} />
                  ) : activities.length === 0 ? (
                    <p className="rounded-[var(--radius-xs)] border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--text-muted)]">
                      No activity logged yet. Log your first call or WhatsApp message above.
                    </p>
                  ) : (
                    <ol className="space-y-2.5">
                      {activities.map((a) => (
                        <li
                          key={a.id}
                          className="flex gap-3 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-3"
                        >
                          <ActivityIcon type={a.type} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold capitalize text-[var(--text-primary)]">
                                {a.type.replace(/_/g, ' ')}
                                {a.outcome && (
                                  <span className="ml-1.5 font-medium text-[var(--text-secondary)]">
                                    · {a.outcome.replace(/_/g, ' ')}
                                  </span>
                                )}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {new Date(a.created_at).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </span>
                            </div>
                            {a.body && (
                              <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">
                                {a.body}
                              </p>
                            )}
                            {a.actor_name && (
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                Logged by {a.actor_name}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            ) : (
              <dl className="divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-1">
                <DetailField label="Phone" value={<span className="font-mono">{formatPhone(selectedLead.phone)}</span>} />
                <DetailField label="Email" value={selectedLead.email || '--'} />
                <DetailField label="Project" value={selectedLead.projects?.name || 'General consultation'} />
                <DetailField label="City / Localities" value={selectedLead.sub_locations?.join(', ') || selectedLead.projects?.location || selectedLead.city || 'Pune'} />
                <DetailField label="Budget" value={formatBudget(selectedLead.budget_min, selectedLead.budget_max, Boolean(selectedLead.is_open_budget))} />
                <DetailField label="Configuration" value={selectedLead.bhk_types?.join(', ') || '--'} />
                <DetailField label="Timeline" value={selectedLead.timeline?.replace(/_/g, ' ') || '--'} />
                <DetailField label="Budget Readiness" value={selectedLead.budget_ready?.replace(/_/g, ' ') || '--'} />
                <DetailField label="Finance Type" value={selectedLead.finance_type?.replace(/_/g, ' ') || '--'} />
                <DetailField label="Decision Maker" value={selectedLead.decision_maker?.replace(/_/g, ' ') || '--'} />
                <DetailField label="Purpose" value={selectedLead.purpose?.replace(/_/g, ' ') || '--'} />
                <DetailField label="First-Contact SLA" value={<SlaBadge lead={selectedLead} />} />
                <DetailField
                  label="Site Visit"
                  value={
                    selectedLead.site_visit_at
                      ? new Date(selectedLead.site_visit_at).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : 'Not scheduled'
                  }
                />
              </dl>
            )}
          </div>
        )}
      </CrmSlideOver>

      {/* Stage Transition Dialog (Site Visit Date / Deal Value / Lost Reason) */}
      <StatusDialog
        open={Boolean(statusDialogLead)}
        onClose={() => setStatusDialogLead(null)}
        title={
          statusDialogLead
            ? `Update ${statusDialogLead.lead.name} to ${statusDialogLead.targetStatus.replace(/_/g, ' ')}`
            : 'Update stage'
        }
        currentStatus={statusDialogLead?.targetStatus}
        initialLostReason={statusDialogLead?.lead.lost_reason}
        initialSiteVisitAt={statusDialogLead?.lead.site_visit_at}
        initialClosedValue={statusDialogLead?.lead.closed_value}
        onSubmit={handleStatusDialogSubmit}
      />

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
