'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Briefcase, RefreshCw, UserCheck } from 'lucide-react'
import { adminFetch } from '@/lib/admin-fetch'
import PageHeader from '@/components/admin/ui/PageHeader'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import Stat from '@/components/ui/Stat'
import { formatINR } from '@/lib/finance-calculations'
import type { AdvisorProfile, CaseRecord } from '@/types/advisor'

interface AssignmentSuggestion {
  advisorId: string
  score: number
  reasons: string[]
}

interface UnassignedCase extends CaseRecord {
  suggestions: AssignmentSuggestion[]
}

interface WorkloadRow {
  id: string
  name: string
  staff_role: string
  open_cases: number
  max_active_cases: number
  onboarded: boolean
}

interface AdminCasesPayload {
  unassigned: UnassignedCase[]
  slaBreaches: CaseRecord[]
  activeCount: number
  workload: WorkloadRow[]
  advisors: AdvisorProfile[]
}

async function fetchAdminCases(): Promise<AdminCasesPayload> {
  const res = await adminFetch('/api/admin/cases')
  if (!res.ok) throw new Error('Could not load cases')
  return (await res.json()) as AdminCasesPayload
}

export default function AdminCasesPage() {
  const [data, setData] = useState<AdminCasesPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [assigningId, setAssigningId] = useState<string | null>(null)

  const refresh = () => {
    setLoading(true)
    fetchAdminCases()
      .then((payload) => setData(payload))
      .catch(() => toast.error('Could not load case oversight data'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    let active = true
    fetchAdminCases()
      .then((payload) => {
        if (active) setData(payload)
      })
      .catch(() => {
        if (active) toast.error('Could not load case oversight data')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const assignCase = async (caseId: string, advisorId: string, reason?: string) => {
    if (!advisorId) return
    setAssigningId(caseId)
    try {
      const res = await adminFetch(`/api/admin/cases/${caseId}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ advisorId, reason }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not assign case')
        return
      }
      toast.success('Case assigned to advisor')
      refresh()
    } finally {
      setAssigningId(null)
    }
  }

  const advisorNameById = new Map((data?.advisors ?? []).map((a) => [a.id, a.name]))
  const activeAdvisors = (data?.advisors ?? []).filter((a) => a.is_active)
  const avgLoad =
    data && data.workload.length > 0
      ? Math.round((data.workload.reduce((sum, w) => sum + w.open_cases, 0) / data.workload.length) * 10) / 10
      : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Case Oversight"
        description="Assign incoming consulting cases using transparent capacity and expertise matching, and monitor SLA alerts."
        actions={
          <Button type="button" variant="secondary" size="sm" onClick={refresh} disabled={loading}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Unassigned queue" value={data?.unassigned.length ?? 0} />
        <Stat label="SLA alerts" value={data?.slaBreaches.length ?? 0} />
        <Stat label="Open cases" value={data?.activeCount ?? 0} />
        <Stat label="Avg cases / advisor" value={avgLoad} />
      </div>

      {loading && !data ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-48 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
          <div className="h-48 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              Unassigned Queue ({data?.unassigned.length ?? 0})
            </h2>
            <Card padding="none" className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-[var(--surface-raised)]/60">
                  <tr>
                    {['Case / Buyer', 'Profile', 'Best-fit suggestion', 'Assign advisor'].map((h) => (
                      <th key={h} className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(data?.unassigned ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                        All open cases currently have an assigned advisor.
                      </td>
                    </tr>
                  ) : (
                    (data?.unassigned ?? []).map((c) => {
                      const top = c.suggestions[0]
                      return (
                        <tr key={c.id} className="align-top">
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-[var(--text-primary)]">
                              {(c.summary?.buyer_name as string) || `Case ${c.id.slice(0, 8)}`}
                            </p>
                            <p className="text-xs text-[var(--text-muted)]">
                              Created {new Date(c.created_at).toLocaleString('en-IN')}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[var(--text-secondary)]">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {c.city} · {(c.property_type ?? 'flat').toUpperCase()} · {(c.payment_mode ?? 'loan').toUpperCase()}
                            </p>
                            <p className="mt-0.5 tabular-nums">
                              Budget: {c.budget_max ? formatINR(c.budget_max) : 'TBD'}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            {top ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <Badge tone="success">
                                    {advisorNameById.get(top.advisorId) ?? 'Top match'} (score {top.score})
                                  </Badge>
                                </div>
                                <p className="text-[var(--text-muted)]">{top.reasons.join(' · ')}</p>
                              </div>
                            ) : (
                              <span className="text-[var(--text-muted)]">No eligible onboarded advisor under capacity</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {top && (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={assigningId === c.id}
                                  onClick={() => void assignCase(c.id, top.advisorId, top.reasons.join(', '))}
                                >
                                  <UserCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                  Assign suggested
                                </Button>
                              )}
                              <select
                                aria-label={`Assign advisor for case ${c.id}`}
                                defaultValue=""
                                disabled={assigningId === c.id}
                                onChange={(e) => {
                                  if (e.target.value) void assignCase(c.id, e.target.value, 'Manual admin assignment')
                                }}
                                className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text-primary)]"
                              >
                                <option value="">Choose advisor...</option>
                                {activeAdvisors.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name} ({a.staff_role ?? 'advisor'})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </Card>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                <AlertTriangle className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                SLA Alerts ({data?.slaBreaches.length ?? 0})
              </h2>
              <Card padding="md" className="space-y-3">
                {(data?.slaBreaches ?? []).length === 0 ? (
                  <p className="py-4 text-center text-sm text-[var(--text-muted)]">
                    No SLA breaches detected right now.
                  </p>
                ) : (
                  (data?.slaBreaches ?? []).map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {(c.summary?.buyer_name as string) || `Case ${c.id.slice(0, 8)}`}
                          </span>
                          <Badge tone="warning">{c.accepted_at ? 'Idle > 48h' : 'Unaccepted > 4h'}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          Assigned: {c.advisor_id ? (advisorNameById.get(c.advisor_id) ?? 'Unknown') : 'Unassigned'} · Stage: {c.stage}
                        </p>
                      </div>
                      <select
                        aria-label={`Reassign case ${c.id}`}
                        defaultValue=""
                        disabled={assigningId === c.id}
                        onChange={(e) => {
                          if (e.target.value) void assignCase(c.id, e.target.value, 'SLA breach reassignment')
                        }}
                        className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <option value="">Reassign...</option>
                        {activeAdvisors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))
                )}
              </Card>
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Advisor Workload Distribution
              </h2>
              <Card padding="md" className="space-y-3">
                {(data?.workload ?? []).length === 0 ? (
                  <p className="py-4 text-center text-sm text-[var(--text-muted)]">No active advisors found.</p>
                ) : (
                  (data?.workload ?? []).map((w) => {
                    const pct = Math.min(100, Math.round((w.open_cases / Math.max(1, w.max_active_cases)) * 100))
                    return (
                      <div key={w.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[var(--text-primary)]">
                            {w.name}{' '}
                            <span className="font-normal text-[var(--text-muted)]">({w.staff_role})</span>
                          </span>
                          <span className="font-semibold tabular-nums text-[var(--text-secondary)]">
                            {w.open_cases} / {w.max_active_cases}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                          <div
                            className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-[#DC2626]' : pct >= 70 ? 'bg-[#D97706]' : 'bg-[var(--primary)]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })
                )}
              </Card>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
