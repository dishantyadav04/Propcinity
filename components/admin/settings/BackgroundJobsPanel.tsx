'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, Loader2, Play, RefreshCw, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'

type JobStatus = 'pending' | 'processing' | 'completed' | 'dead_letter'

interface JobRow {
  id: string
  job_type: string
  status: JobStatus
  attempts: number
  max_attempts: number
  run_after: string
  last_error: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
}

const STATUS_FILTERS: Array<{ value: 'all' | JobStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'dead_letter', label: 'Dead-Letter (DLQ)' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'completed', label: 'Completed' },
]

function statusBadgeClass(status: JobStatus): string {
  switch (status) {
    case 'completed':
      return 'bg-[var(--success-light)] text-[var(--success)]'
    case 'dead_letter':
      return 'bg-[var(--danger-light)] text-[var(--danger)]'
    case 'processing':
      return 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
    default:
      return 'bg-[var(--warning-light)] text-[var(--warning)]'
  }
}

export default function BackgroundJobsPanel() {
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [statusFilter, setStatusFilter] = useState<'all' | JobStatus>('all')
  const [loading, setLoading] = useState(true)
  const [draining, setDraining] = useState(false)
  const [retryingId, setRetryingId] = useState<string | null>(null)

  const loadJobs = useCallback(async (filter: 'all' | JobStatus) => {
    setLoading(true)
    try {
      const qs = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`
      const res = await adminFetch(`/api/admin/jobs${qs}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to load jobs')
      setJobs(Array.isArray(data.jobs) ? (data.jobs as JobRow[]) : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load background jobs')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void loadJobs(statusFilter)
    })
    return () => {
      active = false
    }
  }, [loadJobs, statusFilter])

  const counts = useMemo(() => {
    let pending = 0
    let dlq = 0
    let completed = 0
    for (const j of jobs) {
      if (j.status === 'pending' || j.status === 'processing') pending++
      else if (j.status === 'dead_letter') dlq++
      else if (j.status === 'completed') completed++
    }
    return { pending, dlq, completed }
  }, [jobs])

  const handleDrain = async () => {
    setDraining(true)
    try {
      const res = await adminFetch('/api/admin/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'drain' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Drain failed')
      const s = data.summary as { claimed?: number; completed?: number; retried?: number; deadLettered?: number } | undefined
      toast.success(
        `Worker ran: ${s?.completed ?? 0} completed, ${s?.retried ?? 0} retried, ${s?.deadLettered ?? 0} dead-lettered`,
      )
      await loadJobs(statusFilter)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to run worker')
    } finally {
      setDraining(false)
    }
  }

  const handleRetry = async (jobId: string) => {
    setRetryingId(jobId)
    try {
      const res = await adminFetch('/api/admin/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry', jobId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Retry failed')
      toast.success('Dead-letter job re-queued for execution')
      await loadJobs(statusFilter)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to retry job')
    } finally {
      setRetryingId(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Background Job Queue &amp; Dead-Letter Queue
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Tracks lead confirmation emails, ops alerts, and isolated MahaRERA refreshes with automatic backoff retries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadJobs(statusFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleDrain()}
            disabled={draining}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
          >
            {draining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Worker Now
          </button>
        </div>
      </div>

      {/* Summary & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={`rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === f.value
                  ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1 font-medium">
            <Clock className="h-3.5 w-3.5 text-[var(--warning)]" /> {counts.pending} pending
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--danger)]" /> {counts.dlq} DLQ
          </span>
          <span className="inline-flex items-center gap-1 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" /> {counts.completed} completed
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading background jobs...
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No background jobs match this filter.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]">
                <th className="px-4 py-3 font-semibold">Job Type</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Attempts</th>
                <th className="px-4 py-3 font-semibold">Last Error</th>
                <th className="px-4 py-3 font-semibold">Created</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {jobs.map((job) => (
                <tr key={job.id} className="hover:bg-[var(--surface-raised)]/40">
                  <td className="px-4 py-3 font-mono font-semibold text-[var(--text-primary)]">
                    {job.job_type}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(job.status)}`}>
                      {job.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                    {job.attempts} / {job.max_attempts}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-[11px] text-[var(--danger)]" title={job.last_error ?? ''}>
                    {job.last_error || <span className="text-[var(--text-muted)]">—</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-[var(--text-secondary)]">
                    {new Date(job.created_at).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {job.status === 'dead_letter' ? (
                      <button
                        type="button"
                        disabled={retryingId === job.id}
                        onClick={() => void handleRetry(job.id)}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/40 bg-[var(--primary-light)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary-strong)] hover:bg-[var(--primary-strong)] hover:text-white disabled:opacity-50"
                      >
                        {retryingId === job.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        Retry
                      </button>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
