'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Calculator,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { agentFetch } from '@/lib/agent-fetch'
import { useAgent } from '@/components/agent/AgentContext'
import { formatINR } from '@/lib/finance-calculations'
import { formatIndianMobile } from '@/lib/phone'
import {
  LOAN_APPLICATION_STATUSES,
  type LoanApplicationStatusValue,
} from '@/lib/loan-application-schema'
import type { AdminLoanApplicationRecord } from '@/services/loan-applications'
import type { AdminLead } from '@/types/admin-lead'

const STATUS_LABELS: Record<LoanApplicationStatusValue, string> = {
  submitted: 'Submitted',
  documents_pending: 'Documents pending',
  under_review: 'Under review',
  sanctioned: 'Sanctioned',
  disbursed: 'Disbursed',
  rejected: 'Declined',
  withdrawn: 'Withdrawn',
}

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

function calcMonthlyEmi(principal: number, annualRatePct: number, years: number): number {
  if (principal <= 0 || years <= 0) return 0
  const months = years * 12
  const r = annualRatePct / 12 / 100
  if (r <= 0) return Math.round(principal / months)
  const factor = Math.pow(1 + r, months)
  return Math.round((principal * r * factor) / (factor - 1))
}

export default function LoanDeskClient() {
  const { agent, refresh: refreshSummary } = useAgent()
  const [tab, setTab] = useState<DeskTab>('applications')
  const [poolMode, setPoolMode] = useState<'mine' | 'unassigned'>('mine')

  // Applications state
  const [applications, setApplications] = useState<AdminLoanApplicationRecord[]>([])
  const [appsLoading, setAppsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'all' | LoanApplicationStatusValue>('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [nextStatus, setNextStatus] = useState<LoanApplicationStatusValue>('submitted')
  const [note, setNote] = useState('')
  const [savingApp, setSavingApp] = useState(false)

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

  const loadApplications = useCallback(async () => {
    setAppsLoading(true)
    try {
      setApplications(await fetchApplications())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load applications')
    } finally {
      setAppsLoading(false)
    }
  }, [fetchApplications])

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

  const selected = useMemo(
    () => applications.find((a) => a.id === selectedId) ?? null,
    [applications, selectedId],
  )

  const openEditor = (app: AdminLoanApplicationRecord) => {
    setSelectedId(app.id)
    setNextStatus(app.status)
    setNote('')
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
      toast.success('Application claimed to your queue')
      await Promise.all([loadApplications(), refreshSummary()])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to claim application')
    } finally {
      setSavingApp(false)
    }
  }

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    setSavingApp(true)
    try {
      const res = await agentFetch(`/api/agent/loan/applications/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          note: note.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to update application')
      const updated = data.application as AdminLoanApplicationRecord
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setNote('')
      toast.success(`Updated to ${STATUS_LABELS[updated.status]}`)
      await refreshSummary()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update application')
    } finally {
      setSavingApp(false)
    }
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
              body: callbackNoteById[lead.id]?.trim() || 'Connected with borrower regarding home loan.',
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
    <div className="max-w-6xl space-y-5">
      {/* Header + Tabs */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Loan Desk
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Process assigned home loan applications, call back loan inquiries, and quote live lender offers.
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
        </div>
      </div>

      {/* Desk Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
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

      {/* TAB 1: Loan Applications */}
      {tab === 'applications' && (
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
                placeholder="Search borrower, phone, bank, or ref..."
                className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | LoanApplicationStatusValue)
                }
                aria-label="Filter by status"
                className="min-h-10 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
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
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
            <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              {appsLoading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading applications...
                </div>
              ) : applications.length === 0 ? (
                <div className="py-16 text-center">
                  <Landmark className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
                  <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                    {poolMode === 'unassigned'
                      ? 'No unassigned loan applications'
                      : 'No assigned loan applications'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Applications routed to you by admin or claimed from the pool appear here.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
                    <tr>
                      {['Applicant', 'Lender & Offer', 'Loan Amount', 'Stage', 'Action'].map(
                        (h) => (
                          <th
                            key={h}
                            className="px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                          >
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {applications.map((app) => (
                      <tr
                        key={app.id}
                        className={
                          selectedId === app.id
                            ? 'bg-[var(--primary-light)]/35'
                            : 'hover:bg-[var(--surface-raised)]/40'
                        }
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {app.applicantName}
                          </p>
                          <p className="font-mono text-xs text-[var(--text-secondary)]">
                            {formatIndianMobile(app.applicantPhone)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[var(--text-primary)]">{app.bankName}</p>
                          <p className="font-mono text-xs text-[var(--text-muted)]">
                            {app.ratePct.toFixed(2)}% · {app.tenureYears}y
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatINR(app.amount)}
                          <span className="block font-normal text-[var(--text-muted)]">
                            EMI {formatINR(app.emi)}/mo
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold text-[var(--text-primary)]">
                            {STATUS_LABELS[app.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {poolMode === 'unassigned' ? (
                            <button
                              type="button"
                              disabled={savingApp}
                              onClick={() => void claimApplication(app.id)}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00]"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Claim
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditor(app)}
                              className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                            >
                              Manage
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Right Detail & Stage Panel */}
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
              {!selected ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                  <FileText className="h-8 w-8 text-[var(--text-muted)]" />
                  <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                    Select an application
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Review borrower terms, update stage, and record document follow-ups.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="border-b border-[var(--border)] pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-[var(--text-primary)]">
                          {selected.applicantName}
                        </p>
                        <p className="font-mono text-xs text-[var(--text-secondary)]">
                          {formatIndianMobile(selected.applicantPhone)}
                        </p>
                      </div>
                      <a
                        href={`tel:+91${selected.applicantPhone.replace(/\D/g, '').slice(-10)}`}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Call
                      </a>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-3 text-xs">
                      <div>
                        <span className="text-[var(--text-muted)]">Bank</span>
                        <p className="font-semibold text-[var(--text-primary)]">{selected.bankName}</p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Rate / APR</span>
                        <p className="font-mono font-semibold text-[var(--text-primary)]">
                          {selected.ratePct.toFixed(2)}% / {selected.aprPct.toFixed(2)}%
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Loan Amount</span>
                        <p className="font-mono font-semibold text-[var(--text-primary)]">
                          {formatINR(selected.amount)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Property Value</span>
                        <p className="font-mono font-semibold text-[var(--text-primary)]">
                          {formatINR(selected.propertyPrice)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleSaveStatus} className="space-y-3">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                      Update stage
                      <select
                        value={nextStatus}
                        onChange={(e) =>
                          setNextStatus(e.target.value as LoanApplicationStatusValue)
                        }
                        className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      >
                        {LOAN_APPLICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                      Operational note
                      <textarea
                        rows={3}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="e.g., Salary slips & Form 16 received; submitted to HDFC credit desk."
                        className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={savingApp}
                      className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] py-2 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                    >
                      {savingApp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Save stage & note
                    </button>
                  </form>

                  <div className="border-t border-[var(--border)] pt-3">
                    <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                      Audit timeline ({selected.events.length})
                    </p>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {[...selected.events].reverse().map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {STATUS_LABELS[ev.status as LoanApplicationStatusValue] ?? ev.status}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                              <Clock className="h-3 w-3" />
                              {new Date(ev.createdAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                              })}
                            </span>
                          </div>
                          {ev.note && (
                            <p className="mt-1 text-[var(--text-secondary)]">{ev.note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Loan Callbacks */}
      {tab === 'callbacks' && (
        <div className="space-y-3">
          {callbacksLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-16 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading loan callbacks...
            </div>
          ) : callbacks.length === 0 ? (
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-16 text-center">
              <MessageSquare className="mx-auto h-9 w-9 text-[var(--text-muted)]" />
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
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">{lead.name}</p>
                      <p className="font-mono text-xs text-[var(--text-secondary)]">
                        {lead.phone ? formatIndianMobile(lead.phone) : 'No phone'}
                      </p>
                    </div>
                    <span className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2 py-0.5 text-xs font-semibold capitalize text-[var(--text-primary)]">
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
                      <UserPlus className="h-3.5 w-3.5" />
                      Claim callback
                    </button>
                  ) : (
                    <div className="space-y-2 border-t border-[var(--border)] pt-3">
                      <input
                        value={callbackNoteById[lead.id] ?? ''}
                        onChange={(e) =>
                          setCallbackNoteById((prev) => ({ ...prev, [lead.id]: e.target.value }))
                        }
                        placeholder="Quick call note..."
                        className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <div className="flex items-center gap-2">
                        {lead.phone && (
                          <a
                            href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            Call
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={busyCallbackId === lead.id}
                          onClick={() => void handleCallbackAction(lead, { logCall: true })}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                        >
                          Log call connected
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
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--text-muted)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading active lender products...
              </div>
            ) : products.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                No active bank products configured yet.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
                  <tr>
                    {['Lender', 'ROI (% p.a.)', 'Woman Concession', 'Max LTV', 'Max Tenure', 'KFS'].map(
                      (h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {h}
                        </th>
                      ),
                    )}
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
                          {p.interest_rate_max ? ` - ${Number(p.interest_rate_max).toFixed(2)}%` : ''}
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
                            <ExternalLink className="h-3 w-3" />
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
    </div>
  )
}
