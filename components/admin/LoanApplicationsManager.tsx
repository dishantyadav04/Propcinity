'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Check,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'
import { formatINR } from '@/lib/finance-calculations'
import { formatIndianMobile } from '@/lib/phone'
import { LOAN_APPLICATION_STATUSES, type LoanApplicationStatusValue } from '@/lib/loan-application-schema'
import { useAdvisors } from '@/hooks/useAdvisors'
import type { AdminLoanApplicationRecord } from '@/services/loan-applications'

const STATUS_LABELS: Record<LoanApplicationStatusValue, string> = {
  submitted: 'Submitted',
  documents_pending: 'Documents pending',
  under_review: 'Under review',
  sanctioned: 'Sanctioned',
  disbursed: 'Disbursed',
  rejected: 'Declined',
  withdrawn: 'Withdrawn',
}

export default function LoanApplicationsManager() {
  const [applications, setApplications] = useState<AdminLoanApplicationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | LoanApplicationStatusValue>('all')
  const [search, setSearch] = useState('')

  const advisors = useAdvisors()
  const loanAgents = advisors.filter((a) => a.is_active && a.can_access_loan !== false)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [nextStatus, setNextStatus] = useState<LoanApplicationStatusValue>('submitted')
  const [assignedTo, setAssignedTo] = useState<string>('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchApplications = useCallback(async (filterStatus: 'all' | LoanApplicationStatusValue, query: string) => {
    const params = new URLSearchParams()
    if (filterStatus !== 'all') params.set('status', filterStatus)
    if (query.trim()) params.set('q', query.trim())
    const qs = params.toString()
    const res = await adminFetch(`/api/admin/applications${qs ? `?${qs}` : ''}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to load applications')
    return Array.isArray(data.applications) ? (data.applications as AdminLoanApplicationRecord[]) : []
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const rows = await fetchApplications(statusFilter, search)
      setApplications(rows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load loan applications')
    } finally {
      setLoading(false)
    }
  }, [fetchApplications, statusFilter, search])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const rows = await fetchApplications(statusFilter, search)
        if (!active) return
        setApplications(rows)
        setError(null)
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Failed to load loan applications')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [fetchApplications, statusFilter, search])

  const selected = applications.find((a) => a.id === selectedId) ?? null

  const openEditor = (app: AdminLoanApplicationRecord) => {
    setSelectedId(app.id)
    setNextStatus(app.status)
    setAssignedTo(app.assignedTo ?? '')
    setNote('')
  }

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    setSaving(true)
    try {
      const res = await adminFetch(`/api/admin/applications/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          assigned_to: assignedTo || null,
          note: note.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to update status')
      const updated = data.application as AdminLoanApplicationRecord
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setNote('')
      toast.success(`Updated status to ${STATUS_LABELS[updated.status]}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update application')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter & search bar */}
      <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            value={search}
            onChange={(e) => {
              setLoading(true)
              setSearch(e.target.value)
            }}
            placeholder="Search applicant, phone, bank, or ref..."
            aria-label="Search loan applications"
            className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="admin-app-status-filter">
            Filter by status
          </label>
          <select
            id="admin-app-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setLoading(true)
              setStatusFilter(e.target.value as 'all' | LoanApplicationStatusValue)
            }}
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
            onClick={() => void load()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 text-sm text-[var(--danger)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Selected application update drawer/panel */}
      {selected && (
        <form
          onSubmit={handleSaveStatus}
          className="space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {selected.applicantName} · {selected.bankName}
              </h2>
              <p className="font-mono text-xs text-[var(--text-muted)]">
                Ref LN-{selected.id.slice(0, 8).toUpperCase()} · {formatIndianMobile(selected.applicantPhone)}{' '}
                <span className="rounded bg-[var(--warning-light)] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[var(--warning)]">
                  {selected.phoneVerified ? 'Verified' : 'Unverified'}
                </span>{' '}
                · {formatINR(selected.amount)} ({selected.tenureYears}y) · APR {selected.aprPct.toFixed(2)}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="min-h-11 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">New status</span>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as LoanApplicationStatusValue)}
                className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {LOAN_APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Assign loan agent</span>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="">Unassigned</option>
                {loanAgents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-bold text-[var(--text-primary)]">Status note (logged in timeline)</span>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Requested latest 6m salary bank statements"
                className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Save status &amp; log event
            </button>
          </div>

          {selected.events.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
              <p className="text-xs font-bold text-[var(--text-primary)]">Event log ({selected.events.length})</p>
              <ol className="space-y-1">
                {selected.events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--background)] px-3 py-1.5 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                      <strong>{STATUS_LABELS[ev.status]}</strong>
                      {ev.note && <span className="text-[var(--text-secondary)]">— {ev.note}</span>}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {new Date(ev.createdAt).toLocaleString('en-IN')}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </form>
      )}

      {/* Applications table */}
      {loading ? (
        <div
          role="status"
          aria-label="Loading loan applications"
          className="flex items-center justify-center py-12 text-[var(--text-muted)]"
        >
          <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">No loan applications found</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Borrower applications submitted through /loans/apply will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Lender &amp; Offer</th>
                <th className="px-4 py-3">Loan / Property</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Loan Agent</th>
                <th className="px-4 py-3">Consent</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {applications.map((app) => (
                <tr key={app.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-bold text-[var(--text-primary)]">{app.applicantName}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-[var(--text-muted)]">
                      <span>{formatIndianMobile(app.applicantPhone)}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                          app.phoneVerified
                            ? 'bg-[var(--success-light)] text-[var(--success)]'
                            : 'bg-[var(--warning-light)] text-[var(--warning)]'
                        }`}
                      >
                        {app.phoneVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-bold text-[var(--text-primary)]">{app.bankName}</p>
                    <p className="font-mono text-[var(--text-secondary)]">
                      APR {app.aprPct.toFixed(2)}% · Rate {app.ratePct.toFixed(2)}%
                    </p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">As of {app.rateAsOf}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    <p className="font-bold text-[var(--text-primary)]">{formatINR(app.amount)}</p>
                    <p className="text-[var(--text-muted)]">
                      Property {formatINR(app.propertyPrice)} · {app.tenureYears}y
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-2 py-0.5 font-semibold text-[var(--text-primary)]">
                      {STATUS_LABELS[app.status]}
                    </span>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">{app.events.length} event(s)</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {app.assignedAdvisorName ? (
                      <span className="font-semibold text-[var(--text-primary)]">
                        {app.assignedAdvisorName}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                    <p>v{app.consentVersion}</p>
                    <p>{new Date(app.consentAt).toLocaleDateString('en-IN')}</p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditor(app)}
                      className="min-h-11 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                    >
                      Update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
