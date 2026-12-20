'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, BarChart3, Eye, Target, Users } from 'lucide-react'
import PageHeader from '@/components/admin/ui/PageHeader'
import PageLoader from '@/components/ui/PageLoader'
import { adminFetch } from '@/lib/admin-fetch'
import { humanizeStatus } from '@/lib/lead-format'
import type { ProjectAnalytics } from '@/types/project'

const RANGES = [7, 30, 90] as const

export default function ProjectAnalyticsPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const [days, setDays] = useState<number>(30)
  const [data, setData] = useState<ProjectAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()

    adminFetch(`/api/admin/projects/${id}/analytics?days=${days}`, { signal: controller.signal })
      .then(async (res) => {
        const payload = await res.json().catch(() => null) as (ProjectAnalytics & { error?: string }) | null
        if (!res.ok || !payload) {
          setError(payload?.error ?? 'Could not load analytics')
          setData(null)
          return
        }
        setError('')
        setData(payload)
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return
        setError('Could not load analytics')
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [id, days])

  if (loading && !data) return <PageLoader />

  const maxViews = Math.max(1, ...(data?.daily.map((row) => row.views) ?? [0]))
  const conversion = data && data.totalViews > 0
    ? ((data.leads.total / data.totalViews) * 100).toFixed(1)
    : '0.0'

  const statusRows = Object.entries(data?.leads.byStatus ?? {})
    .sort((a, b) => b[1] - a[1])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project analytics"
        description="First-party page views and lead conversion for this project."
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Projects', href: '/admin/projects' },
          { label: 'Analytics' },
        ]}
        actions={
          <Link
            href={`/admin/projects/${id}/edit`}
            className="inline-flex h-10 items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to edit
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((range) => (
          <button
            key={range}
            type="button"
            onClick={() => {
              setDays(range)
              setLoading(true)
              setError('')
            }}
            aria-pressed={days === range}
            className={`min-h-10 rounded-[var(--radius-xs)] border px-3 text-sm font-bold ${
              days === range
                ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
            }`}
          >
            Last {range} days
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon={Eye} label={`Views (${days}d)`} value={data?.totalViews.toLocaleString('en-IN') ?? '0'} />
        <StatCard icon={Users} label="Leads" value={data?.leads.total.toLocaleString('en-IN') ?? '0'} />
        <StatCard icon={Target} label="Lead conversion" value={`${conversion}%`} />
      </div>

      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
            Daily views
          </h2>
        </div>

        {!data || data.daily.every((row) => row.views === 0) ? (
          <p className="mt-6 text-sm font-medium text-[var(--text-muted)]">
            No views recorded in this range yet.
          </p>
        ) : (
          <div className="mt-5 flex h-40 items-end gap-1" role="img" aria-label={`Daily views for the last ${days} days`}>
            {data.daily.map((row) => (
              <div
                key={row.day}
                title={`${row.day}: ${row.views} view${row.views === 1 ? '' : 's'}`}
                className="min-h-1 flex-1 rounded-t-sm bg-[var(--primary)]/75 transition-colors duration-150 hover:bg-[var(--primary)]"
                style={{ height: `${Math.max(2, (row.views / maxViews) * 100)}%` }}
              />
            ))}
          </div>
        )}

        {data && data.daily.length > 0 && (
          <div className="mt-2 flex justify-between font-mono text-xs font-medium text-[var(--text-muted)]">
            <span>{data.daily[0].day}</span>
            <span>{data.daily[data.daily.length - 1].day}</span>
          </div>
        )}
      </section>

      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-xs font-semibold text-[var(--text-secondary)]">
          Leads by status
        </h2>
        {statusRows.length === 0 ? (
          <p className="mt-3 text-sm font-medium text-[var(--text-muted)]">No leads for this project yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {statusRows.map(([status, count]) => (
              <li key={status} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-medium text-[var(--text-secondary)]">{humanizeStatus(status)}</span>
                <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">{count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Eye
  label: string
  value: string
}) {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex items-center gap-2 text-[var(--text-muted)]">
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>
      </div>
      <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[var(--text-primary)]">{value}</p>
    </div>
  )
}
