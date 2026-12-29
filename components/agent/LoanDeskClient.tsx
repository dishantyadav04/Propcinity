'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  Calculator,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  FileCheck2,
  FileText,
  Landmark,
  LayoutGrid,
  List,
  Loader2,
  MessageCircle,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { AdvisorAvatar, DetailField } from '@/components/admin/leads/shared'
import {
  CrmSlideOver,
  CrmTableSkeleton,
  FollowUpPresets,
  LOAN_WHATSAPP_TEMPLATES,
  StageStepper,
  buildLoanWhatsappUrl,
  formatCompactINR,
  type LoanWhatsappTemplateId,
} from '@/components/agent/CrmPrimitives'
import { agentFetch } from '@/lib/agent-fetch'
import { useAgent } from '@/components/agent/AgentContext'
import { formatINR } from '@/lib/finance-calculations'
import { formatIndianMobile } from '@/lib/phone'
import { relativeTime } from '@/lib/lead-sla'
import { isOverdue, toLocalInput } from '@/lib/lead-format'
import {
  LOAN_APPLICATION_STATUSES,
  type LoanApplicationStatusValue,
} from '@/lib/loan-application-schema'
import type { AdminLoanApplicationRecord } from '@/services/loan-applications'
import type { AdminLead } from '@/types/admin-lead'

const STATUS_LABELS: Record<LoanApplicationStatusValue, string> = {
  submitted: 'Submitted',
  documents_pending: 'Docs pending',
  under_review: 'Under review',
  sanctioned: 'Sanctioned',
  disbursed: 'Disbursed',
  rejected: 'Declined',
  withdrawn: 'Withdrawn',
}

const LOAN_PIPELINE_STAGES: ReadonlyArray<{
  value: LoanApplicationStatusValue
  label: string
}> = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'documents_pending', label: 'Docs pending' },
  { value: 'under_review', label: 'Under review' },
  { value: 'sanctioned', label: 'Sanctioned' },
  { value: 'disbursed', label: 'Disbursed' },
]

const STANDARD_LOAN_DOCS = [
  'PAN Card & Aadhaar (KYC)',
  'Last 3 months salary slips / 2 yrs ITR',
  'Last 6 months bank statements',
  'Form 16 / Employment or Business proof',
  'Property cost sheet / Agreement copy',
] as const

type LoanProductRow = {
  id: string
  product_type: string
  interest_rate_min: number
  interest_rate_max: number | null
  woman_concession_pct: number
  processing_fee_pct: number | null
  processing_fee_flat: number | null
  max_ltv_pct: number | null
  max_tenure_years: number | null
  min_loan_amount: number | null
  max_loan_amount: number | null
  kfs_url: string | null
  penal_charges: string | null
  rate_as_of: string | null
  banks: { id: string; name: string; short_name: string | null } | null
}

type DeskTab = 'applications' | 'callbacks' | 'rates'
type ViewMode = 'list' | 'board'
type DrawerTab = 'timeline' | 'docs'

function calcMonthlyEmi(principal: number, annualRatePct: number, years: number): number {
  if (principal <= 0 || years <= 0) return 0
  const months = years * 12
  const r = annualRatePct / 12 / 100
  if (r <= 0) return Math.round(principal / months)
  const factor = Math.pow(1 + r, months)
  return Math.round((principal * r * factor) / (factor - 1))
}

export default function LoanDeskClient() {
  const searchParams = useSearchParams()
  const initialTab = (searchParams?.get('tab') as DeskTab | null) || 'applications'
  const initialStatus = searchParams?.get('status') || 'all'
  const initialAppId = searchParams?.get('app') || null

  const { agent, refresh: refreshSummary } = useAgent()
  const searchRef = useRef<HTMLInputElement>(null)

  const [tab, setTab] = useState<DeskTab>(
    initialTab === 'callbacks' || initialTab === 'rates' ? initialTab : 'applications',
  )
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [poolMode, setPoolMode] = useState<'mine' | 'unassigned'>('mine')

  // Applications state
  const [applications, setApplications] = useState<AdminLoanApplicationRecord[]>([])
  const [appsLoading, setAppsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | LoanApplicationStatusValue>(
    (LOAN_APPLICATION_STATUSES as readonly string[]).includes(initialStatus)
      ? (initialStatus as LoanApplicationStatusValue)
      : 'all',
  )
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialAppId)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('timeline')
  const [waMenuOpen, setWaMenuOpen] = useState(false)
  const [nextStatus, setNextStatus] = useState<LoanApplicationStatusValue>('submitted')
  const [nextFollowUp, setNextFollowUp] = useState('')
  const [note, setNote] = useState('')
  const [savingApp, setSavingApp] = useState(false)
  const [checkedDocsByApp, setCheckedDocsByApp] = useState<Record<string, Record<string, boolean>>>(
    {},
  )

  // Callbacks state
  const [callbacks, setCallbacks] = useState<AdminLead[]>([])
  const [callbacksLoading, setCallbacksLoading] = useState(false)
  const [callbackNoteById, setCallbackNoteById] = useState<Record<string, string>>({})
  const [busyCallbackId, setBusyCallbackId] = useState<string | null>(null)

  // Lender rate sheet + EMI calculator state
  const [products, setProducts] = useState<LoanProductRow[]>([])
  const [productsLoading, setProductsLoading] = useState(false)
  const [calcAmount, setCalcAmount] = useState(7500000)
  const [calcRate, setCalcRate] = useState(8.5)
  const [calcTenure, setCalcTenure] = useState(20)

  const canClaimPool = agent?.visibilityScope === 'team_pool'

  const fetchApplications = useCallback(async () => {
    const params = new URLSearchParams()
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (search.trim()) params.set('q', search.trim())
    if (poolMode === 'unassigned') params.set('pool', 'unassigned')
    const qs = params.toString()
    const res = await agentFetch(`/api/agent/loan/applications${qs ? `?${qs}` : ''}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load applications')
    return Array.isArray(data.applications)
      ? (data.applications as AdminLoanApplicationRecord[])
      : []
  }, [statusFilter, search, poolMode])

  const loadApplications = async () => {
    setAppsLoading(true)
    try {
      setApplications(await fetchApplications())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load applications')
    } finally {
      setAppsLoading(false)
    }
  }

  const fetchCallbacks = useCallback(async () => {
    const params = new URLSearchParams()
    if (poolMode === 'unassigned') params.set('pool', 'unassigned')
    const qs = params.toString()
    const res = await agentFetch(`/api/agent/loan/callbacks${qs ? `?${qs}` : ''}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load loan callbacks')
    return Array.isArray(data.leads) ? (data.leads as AdminLead[]) : []
  }, [poolMode])

  const loadCallbacks = useCallback(async () => {
    setCallbacksLoading(true)
    try {
      setCallbacks(await fetchCallbacks())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load callbacks')
    } finally {
      setCallbacksLoading(false)
    }
  }, [fetchCallbacks])

  const fetchProducts = useCallback(async () => {
    const res = await agentFetch('/api/agent/loan/products')
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Could not load lender products')
    return Array.isArray(data.products) ? (data.products as LoanProductRow[]) : []
  }, [])

  useEffect(() => {
    let active = true
    if (tab === 'applications') {
      void (async () => {
        try {
          const rows = await fetchApplications()
          if (active) setApplications(rows)
        } catch (err) {
          if (active) toast.error(err instanceof Error ? err.message : 'Failed to load applications')
        } finally {
          if (active) setAppsLoading(false)
        }
      })()
    } else if (tab === 'callbacks') {
      void (async () => {
        try {
          const rows = await fetchCallbacks()
          if (active) setCallbacks(rows)
        } catch (err) {
          if (active) toast.error(err instanceof Error ? err.message : 'Failed to load callbacks')
        } finally {
          if (active) setCallbacksLoading(false)
        }
      })()
    } else if (tab === 'rates' && products.length === 0) {
      void (async () => {
        try {
          const rows = await fetchProducts()
          if (active) setProducts(rows)
        } catch (err) {
          if (active) toast.error(err instanceof Error ? err.message : 'Failed to load lender rates')
        } finally {
          if (active) setProductsLoading(false)
        }
      })()
    }
    return () => {
      active = false
    }
  }, [tab, fetchApplications, fetchCallbacks, fetchProducts, products.length])

  // Keyboard shortcuts: '/' search, 'b' toggle List/Board
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '/') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key === 'b' && tab === 'applications') {
        event.preventDefault()
        setViewMode((prev) => (prev === 'list' ? 'board' : 'list'))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [tab])

  const selected = useMemo(
    () => applications.find((a) => a.id === selectedId) ?? null,
    [applications, selectedId],
  )

  const stageStats = useMemo(() => {
    const map: Record<string, { count: number; volume: number }> = {}
    let totalVolume = 0
    for (const app of applications) {
      if (!map[app.status]) map[app.status] = { count: 0, volume: 0 }
      map[app.status].count += 1
      map[app.status].volume += app.amount
      totalVolume += app.amount
    }
    return { map, totalVolume }
  }, [applications])

  const openEditor = (app: AdminLoanApplicationRecord) => {
    setSelectedId(app.id)
    setNextStatus(app.status)
    setNextFollowUp(toLocalInput(app.nextFollowUpAt))
    setNote('')
    setDrawerTab('timeline')
    setWaMenuOpen(false)
  }

  const closeEditor = () => {
    setSelectedId(null)
    setWaMenuOpen(false)
  }

  const claimApplication = async (id: string) => {
    setSavingApp(true)
    try {
      const res = await agentFetch(`/api/agent/loan/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claim: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not claim application')
      toast.success('Loan file claimed to your pipeline')
      await Promise.all([loadApplications(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to claim application')
    } finally {
      setSavingApp(false)
    }
  }

  const updateApplicationStage = async (
    app: AdminLoanApplicationRecord,
    targetStatus: LoanApplicationStatusValue,
    customNote?: string | null,
    followUpLocal?: string,
  ) => {
    setSavingApp(true)
    try {
      const res = await agentFetch(`/api/agent/loan/applications/${app.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: targetStatus,
          note: customNote?.trim() || null,
          ...(followUpLocal !== undefined
            ? { next_follow_up_at: followUpLocal ? new Date(followUpLocal).toISOString() : null }
            : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to update application')
      const updated = data.application as AdminLoanApplicationRecord
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setNextStatus(updated.status)
      setNote('')
      toast.success(`Updated to ${STATUS_LABELS[updated.status]}`)
      await refreshSummary()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update application')
    } finally {
      setSavingApp(false)
    }
  }

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    await updateApplicationStage(selected, nextStatus, note, nextFollowUp)
  }

  const openLoanWhatsapp = (
    app: AdminLoanApplicationRecord,
    templateId: LoanWhatsappTemplateId,
  ) => {
    const checked = checkedDocsByApp[app.id] ?? {}
    const missingDocs = STANDARD_LOAN_DOCS.filter((doc) => !checked[doc])
    const url = buildLoanWhatsappUrl({
      phone: app.applicantPhone,
      applicantName: app.applicantName,
      bankName: app.bankName,
      amount: app.amount,
      advisorName: agent?.name ?? 'Propcinity Loan Desk',
      templateId,
      missingDocs,
    })
    window.open(url, '_blank', 'noopener,noreferrer')
    setWaMenuOpen(false)
  }

  const toggleDoc = (appId: string, doc: string) => {
    setCheckedDocsByApp((prev) => ({
      ...prev,
      [appId]: {
        ...(prev[appId] ?? {}),
        [doc]: !(prev[appId]?.[doc] ?? false),
      },
    }))
  }

  const handleCallbackAction = async (
    lead: AdminLead,
    payload: { claim?: boolean; logCall?: boolean },
  ) => {
    setBusyCallbackId(lead.id)
    try {
      const body = payload.claim
        ? { claim: true }
        : {
            activity: {
              type: 'call',
              outcome: 'connected',
              body:
                callbackNoteById[lead.id]?.trim() ||
                'Connected with borrower regarding home loan.',
            },
          }
      const res = await agentFetch(`/api/agent/loan/callbacks/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Action failed')
      toast.success(payload.claim ? 'Callback claimed to your queue' : 'Call logged')
      setCallbackNoteById((prev) => ({ ...prev, [lead.id]: '' }))
      await Promise.all([loadCallbacks(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusyCallbackId(null)
    }
  }

  const quickEmi = calcMonthlyEmi(calcAmount, calcRate, calcTenure)

  return (
    <div className="max-w-7xl space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Loan CRM
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {applications.length}
            </span>{' '}
            file{applications.length === 1 ? '' : 's'} ·{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {formatCompactINR(stageStats.totalVolume)}
            </span>{' '}
            total volume shown · Manage borrower documents, bank stages, and loan callbacks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canClaimPool && tab !== 'rates' && (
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
                My queue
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

          {tab === 'applications' && poolMode === 'mine' && (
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

      {/* Desk Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
        {(
          [
            { id: 'applications', label: 'Loan Applications', icon: FileText },
            { id: 'callbacks', label: 'Loan Callbacks', icon: MessageSquare },
            { id: 'rates', label: 'Lender Rates & EMI Quote', icon: Calculator },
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

      {/* TAB 1: Loan Applications */}
      {tab === 'applications' && (
        <div className="space-y-4">
          {/* Interactive Stage Volume Ribbon (List View) */}
          {viewMode === 'list' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === 'all'
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All stages
              </button>
              {LOAN_PIPELINE_STAGES.map((st) => {
                const active = statusFilter === st.value
                const stat = stageStats.map[st.value]
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setStatusFilter(active ? 'all' : st.value)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{st.label}</span>
                    {stat && stat.count > 0 && (
                      <span className="rounded bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)]">
                        {stat.count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Filter Toolbar */}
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
                placeholder="Search borrower, phone, bank, or ref... (press /)"
                className="h-9 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] py-1.5 pl-9 pr-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | LoanApplicationStatusValue)
                }
                aria-label="Filter by status"
                className="h-9 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="all">All statuses</option>
                {LOAN_APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void loadApplications()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          {/* Pipeline Board View (with Volume per Stage) */}
          {viewMode === 'board' && poolMode === 'mine' ? (
            appsLoading ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="shimmer h-64 rounded-[var(--radius)]" />
                ))}
              </div>
            ) : (
              <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
                {LOAN_PIPELINE_STAGES.map((col) => {
                  const colApps = applications.filter((a) => a.status === col.value)
                  const colVol = colApps.reduce((sum, a) => sum + a.amount, 0)
                  return (
                    <div
                      key={col.value}
                      className="flex w-72 shrink-0 flex-col rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)]/40"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2.5">
                        <div>
                          <p className="text-xs font-bold text-[var(--text-primary)]">
                            {col.label}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--text-muted)]">
                            {formatCompactINR(colVol)}
                          </p>
                        </div>
                        <span className="rounded-[var(--radius-xs)] bg-[var(--surface)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                          {colApps.length}
                        </span>
                      </div>

                      <div className="flex-1 space-y-2 p-2.5">
                        {colApps.length === 0 ? (
                          <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                            No files
                          </p>
                        ) : (
                          colApps.map((app) => (
                            <button
                              key={app.id}
                              type="button"
                              onClick={() => openEditor(app)}
                              className="block w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition-colors hover:border-[var(--primary-strong)]"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                                  {app.applicantName}
                                </p>
                                <span className="shrink-0 font-mono text-xs font-bold text-[var(--primary-strong)]">
                                  {formatCompactINR(app.amount)}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                                {app.bankName} · {app.ratePct.toFixed(2)}% ({app.tenureYears}y)
                              </p>
                              <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                                <span className="font-mono">
                                  EMI {formatINR(app.emi)}/m
                                </span>
                                <span>{app.events.length} logs</span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          ) : (
            /* List Table View */
            <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {appsLoading ? (
                <CrmTableSkeleton rows={6} />
              ) : applications.length === 0 ? (
                <div className="py-16 text-center">
                  <Landmark className="mx-auto h-9 w-9 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                    {poolMode === 'unassigned'
                      ? 'No unassigned loan applications'
                      : 'No loan applications match these filters'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Applications routed by admin or claimed from the unassigned pool appear here.
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[58rem] text-left text-sm">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]/60">
                    <tr>
                      {[
                        'Borrower',
                        'Lender & Rate',
                        'Loan / LTV',
                        'Stage',
                        'Follow-up',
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
                    {applications.map((app) => {
                      const ltv =
                        app.propertyPrice > 0
                          ? Math.round((app.amount / app.propertyPrice) * 100)
                          : 0
                      const overdue = isOverdue(app.nextFollowUpAt)
                      return (
                        <tr
                          key={app.id}
                          onClick={() => poolMode === 'mine' && openEditor(app)}
                          className={`transition-colors ${
                            poolMode === 'mine' ? 'cursor-pointer' : ''
                          } ${
                            selectedId === app.id
                              ? 'bg-[var(--primary-light)]/35'
                              : 'hover:bg-[var(--surface-raised)]/40'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <AdvisorAvatar name={app.applicantName} />
                              <div>
                                <p className="font-bold text-[var(--text-primary)]">
                                  {app.applicantName}
                                </p>
                                <p className="font-mono text-xs text-[var(--text-secondary)]">
                                  {formatIndianMobile(app.applicantPhone)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[var(--text-primary)]">{app.bankName}</p>
                            <p className="font-mono text-xs text-[var(--text-muted)]">
                              {app.ratePct.toFixed(2)}% ROI · {app.tenureYears}y
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums">
                            <p className="font-bold text-[var(--text-primary)]">
                              {formatINR(app.amount)}
                            </p>
                            <p className="text-[var(--text-muted)]">
                              EMI {formatINR(app.emi)} · LTV {ltv}%
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                              {STATUS_LABELS[app.status]}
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
                              {relativeTime(app.nextFollowUpAt)}
                            </span>
                          </td>
                          <td
                            className="px-4 py-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {poolMode === 'unassigned' ? (
                              <button
                                type="button"
                                disabled={savingApp}
                                onClick={() => void claimApplication(app.id)}
                                className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00]"
                              >
                                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                Claim
                              </button>
                            ) : (
                              <div className="flex items-center gap-1">
                                <a
                                  href={`tel:+91${app.applicantPhone.replace(/\D/g, '').slice(-10)}`}
                                  aria-label={`Call ${app.applicantName}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openLoanWhatsapp(
                                      app,
                                      app.status === 'documents_pending'
                                        ? 'doc_checklist'
                                        : 'intro_call',
                                    )
                                  }
                                  aria-label={`WhatsApp ${app.applicantName}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--success)] hover:border-[var(--success)]/50"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditor(app)}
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

      {/* TAB 2: Loan Callbacks */}
      {tab === 'callbacks' && (
        <div className="space-y-3">
          {callbacksLoading ? (
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              <CrmTableSkeleton rows={4} />
            </div>
          ) : callbacks.length === 0 ? (
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-16 text-center">
              <MessageSquare className="mx-auto h-9 w-9 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                No loan callbacks in this queue
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Loan advisor callbacks and referrals from Property Desk appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {callbacks.map((lead) => (
                <div
                  key={lead.id}
                  className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <AdvisorAvatar name={lead.name} />
                      <div>
                        <p className="font-bold text-[var(--text-primary)]">{lead.name}</p>
                        <p className="font-mono text-xs text-[var(--text-secondary)]">
                          {lead.phone ? formatIndianMobile(lead.phone) : 'No phone'}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold capitalize text-[var(--text-primary)]">
                      {lead.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
                    {lead.requested_loan_amount && (
                      <span className="rounded bg-[var(--primary-light)] px-2 py-0.5 font-mono font-semibold text-[var(--primary-strong)]">
                        Loan {formatINR(lead.requested_loan_amount)}
                      </span>
                    )}
                    {(lead.loan_products?.banks?.name || lead.chosen_bank) && (
                      <span className="rounded bg-[var(--surface-raised)] px-2 py-0.5 font-medium">
                        Bank: {lead.loan_products?.banks?.name || lead.chosen_bank}
                      </span>
                    )}
                    {lead.projects?.name && (
                      <span className="rounded bg-[var(--surface-raised)] px-2 py-0.5 font-medium">
                        Project: {lead.projects.name}
                      </span>
                    )}
                  </div>

                  {poolMode === 'unassigned' ? (
                    <button
                      type="button"
                      disabled={busyCallbackId === lead.id}
                      onClick={() => void handleCallbackAction(lead, { claim: true })}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] py-2 text-xs font-semibold text-white hover:bg-[#AD2E00]"
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Claim callback
                    </button>
                  ) : (
                    <div className="space-y-2 border-t border-[var(--border)] pt-3">
                      <input
                        value={callbackNoteById[lead.id] ?? ''}
                        onChange={(e) =>
                          setCallbackNoteById((prev) => ({ ...prev, [lead.id]: e.target.value }))
                        }
                        placeholder="Quick call summary..."
                        className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <div className="flex items-center gap-2">
                        {lead.phone && (
                          <>
                            <a
                              href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                            >
                              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                              Call
                            </a>
                            <a
                              href={buildLoanWhatsappUrl({
                                phone: lead.phone,
                                applicantName: lead.name,
                                bankName:
                                  lead.loan_products?.banks?.name ||
                                  lead.chosen_bank ||
                                  'our partner banks',
                                amount: lead.requested_loan_amount ?? 5000000,
                                advisorName: agent?.name ?? 'Propcinity Loan Desk',
                                templateId: 'intro_call',
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/40 bg-[var(--success-light)] px-3 py-1.5 text-xs font-semibold text-[var(--success)]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              WhatsApp
                            </a>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={busyCallbackId === lead.id}
                          onClick={() => void handleCallbackAction(lead, { logCall: true })}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                        >
                          Log connected call
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Lender Rates & Quick EMI Calculator */}
      {tab === 'rates' && (
        <div className="space-y-5">
          <div className="grid gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 md:grid-cols-4">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Loan Amount (Rs)
              <input
                type="number"
                min={100000}
                step={100000}
                value={calcAmount}
                onChange={(e) => setCalcAmount(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Interest Rate (% p.a.)
              <input
                type="number"
                min={5}
                max={20}
                step={0.05}
                value={calcRate}
                onChange={(e) => setCalcRate(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Tenure (Years)
              <input
                type="number"
                min={1}
                max={35}
                value={calcTenure}
                onChange={(e) => setCalcTenure(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            <div className="flex flex-col justify-center rounded-[var(--radius-sm)] bg-[var(--primary-light)] p-3">
              <span className="text-xs font-semibold text-[var(--primary-strong)]">
                Estimated Monthly EMI
              </span>
              <span className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {formatINR(quickEmi)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
            {productsLoading ? (
              <CrmTableSkeleton rows={5} />
            ) : products.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                No active bank products configured yet.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
                  <tr>
                    {[
                      'Lender',
                      'ROI (% p.a.)',
                      'Woman Concession',
                      'Max LTV',
                      'Max Tenure',
                      'KFS',
                    ].map((h) => (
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
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--surface-raised)]/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {p.banks?.name ?? 'Lender'}
                        </p>
                        <p className="text-xs capitalize text-[var(--text-muted)]">
                          {p.product_type.replace(/_/g, ' ')}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--text-primary)]">
                        <button
                          type="button"
                          onClick={() => setCalcRate(Number(p.interest_rate_min))}
                          className="underline decoration-dotted hover:text-[var(--primary-strong)]"
                          title="Click to load into EMI calculator"
                        >
                          {Number(p.interest_rate_min).toFixed(2)}%
                          {p.interest_rate_max
                            ? ` - ${Number(p.interest_rate_max).toFixed(2)}%`
                            : ''}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">
                        {p.woman_concession_pct > 0 ? `-${p.woman_concession_pct}%` : 'None'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">
                        {p.max_ltv_pct ? `${p.max_ltv_pct}%` : '--'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">
                        {p.max_tenure_years ? `${p.max_tenure_years} yrs` : '--'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {p.kfs_url ? (
                          <a
                            href={p.kfs_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
                          >
                            KFS
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-[var(--text-muted)]">--</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Full-Height CRM Loan Application Slide-Over Drawer */}
      <CrmSlideOver
        open={Boolean(selected)}
        onClose={closeEditor}
        title={
          selected && (
            <div className="flex flex-wrap items-center gap-2">
              <span>{selected.applicantName}</span>
              <span className="rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--primary-strong)]">
                {formatCompactINR(selected.amount)}
              </span>
            </div>
          )
        }
        subtitle={
          selected && (
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono">{formatIndianMobile(selected.applicantPhone)}</span>
              <span>·</span>
              <span>{selected.bankName}</span>
              <span>·</span>
              <span className="font-mono">
                Ref LN-{selected.id.slice(0, 8).toUpperCase()}
              </span>
            </span>
          )
        }
        headerActions={
          selected && (
            <>
              <a
                href={`tel:+91${selected.applicantPhone.replace(/\D/g, '').slice(-10)}`}
                className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                Call
              </a>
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
                    {LOAN_WHATSAPP_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => openLoanWhatsapp(selected, tpl.id)}
                        className="block w-full px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            {/* Loan Stage Stepper */}
            <div className="space-y-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Application Stage
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingApp || selected.status === 'rejected'}
                    onClick={() => void updateApplicationStage(selected, 'rejected')}
                    className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)]"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={savingApp || selected.status === 'withdrawn'}
                    onClick={() => void updateApplicationStage(selected, 'withdrawn')}
                    className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                  >
                    Withdraw
                  </button>
                </div>
              </div>
              <StageStepper
                stages={LOAN_PIPELINE_STAGES}
                current={selected.status}
                disabled={savingApp}
                onSelect={(next) => void updateApplicationStage(selected, next)}
              />
            </div>

            {/* Sub-Tabs */}
            <div className="flex gap-1 border-b border-[var(--border)] pb-2">
              {(
                [
                  { id: 'timeline', label: `Notes & Timeline (${selected.events.length})` },
                  { id: 'docs', label: 'Documents & Loan Terms' },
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

            {drawerTab === 'timeline' ? (
              <div className="space-y-5">
                <form
                  onSubmit={handleSaveStatus}
                  className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/30 p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                      Stage
                      <select
                        value={nextStatus}
                        onChange={(e) =>
                          setNextStatus(e.target.value as LoanApplicationStatusValue)
                        }
                        className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      >
                        {LOAN_APPLICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                      Next follow-up
                      <input
                        type="datetime-local"
                        value={nextFollowUp}
                        onChange={(e) => setNextFollowUp(e.target.value)}
                        className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      />
                    </label>
                  </div>

                  <FollowUpPresets onPick={setNextFollowUp} />

                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Operational note
                    <textarea
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Salary slips received; bank credit manager login ID #48219."
                      className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    />
                  </label>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingApp}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                    >
                      {savingApp ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Save update
                    </button>
                  </div>
                </form>

                {/* Audit Timeline */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Audit Timeline
                  </h3>
                  <ol className="space-y-2">
                    {[...selected.events].reverse().map((ev) => (
                      <li
                        key={ev.id}
                        className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[var(--text-primary)]">
                            {STATUS_LABELS[ev.status as LoanApplicationStatusValue] ?? ev.status}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {new Date(ev.createdAt).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                        {ev.note && (
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">{ev.note}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Interactive Document Checklist */}
                <div className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <FileCheck2 className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                      Borrower Document Checklist
                    </div>
                    <button
                      type="button"
                      onClick={() => openLoanWhatsapp(selected, 'doc_checklist')}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--success-light)] px-2.5 py-1 text-[11px] font-semibold text-[var(--success)]"
                    >
                      <MessageCircle className="h-3 w-3" aria-hidden="true" />
                      Request pending on WhatsApp
                    </button>
                  </div>
                  <div className="space-y-2">
                    {STANDARD_LOAN_DOCS.map((doc) => {
                      const isDone = Boolean(checkedDocsByApp[selected.id]?.[doc])
                      return (
                        <label
                          key={doc}
                          className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 py-2 text-xs hover:bg-[var(--surface-raised)]/40"
                        >
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => toggleDoc(selected.id, doc)}
                            className="h-4 w-4 accent-[var(--primary-strong)]"
                          />
                          <span
                            className={
                              isDone
                                ? 'text-[var(--text-muted)] line-through'
                                : 'font-medium text-[var(--text-primary)]'
                            }
                          >
                            {doc}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                {/* Loan Offer Snapshot Details */}
                <dl className="divide-y divide-[var(--border)] rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-1">
                  <DetailField label="Lender" value={selected.bankName} />
                  <DetailField label="Loan Amount" value={<span className="font-mono">{formatINR(selected.amount)}</span>} />
                  <DetailField label="Property Value" value={<span className="font-mono">{formatINR(selected.propertyPrice)}</span>} />
                  <DetailField label="Tenure" value={`${selected.tenureYears} years`} />
                  <DetailField label="ROI / APR" value={<span className="font-mono">{selected.ratePct.toFixed(2)}% / {selected.aprPct.toFixed(2)}%</span>} />
                  <DetailField label="Estimated EMI" value={<span className="font-mono">{formatINR(selected.emi)} / month</span>} />
                  <DetailField label="Processing Fee" value={<span className="font-mono">{formatINR(selected.processingFee)}</span>} />
                  <DetailField label="Phone Status" value={selected.phoneVerified ? 'OTP Verified' : 'Unverified'} />
                  <DetailField label="Consent" value={`v${selected.consentVersion} (${new Date(selected.consentAt).toLocaleDateString('en-IN')})`} />
                </dl>
              </div>
            )}
          </div>
        )}
      </CrmSlideOver>
    </div>
  )
}
