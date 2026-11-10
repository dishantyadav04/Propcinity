'use client'

import { useEffect, useState } from 'react'
import { IndianRupee, Percent, ReceiptText, TrendingUp } from 'lucide-react'
import PageHeader from '@/components/admin/ui/PageHeader'
import PageLoader from '@/components/ui/PageLoader'
import { adminFetch } from '@/lib/admin-fetch'
import { formatINR } from '@/lib/finance-calculations'
import type { RevenueSummary } from '@/types/revenue'

type RangeKey = 'all' | 'month' | '30'

const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: 'month', label: 'This month' },
  { key: '30', label: 'Last 30 days' },
]

function rangeParams(range: RangeKey): URLSearchParams {
  const params = new URLSearchParams()
  const now = new Date()
  const to = now.toISOString()

  if (range === 'month') {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
    params.set('from', from)
    params.set('to', to)
  } else if (range === '30') {
    const from = new Date(now.getTime() - 29 * 86_400_000).toISOString()
    params.set('from', from)
    params.set('to', to)
  }

  return params
}

export default function AdminRevenuePage() {
  const [range, setRange] = useState<RangeKey>('all')
  const [data, setData] = useState<RevenueSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const query = rangeParams(range).toString()

    adminFetch(`/api/admin/revenue${query ? `?${query}` : ''}`, { signal: controller.signal })
      .then(async (res) => {
        const payload = await res.json().catch(() => null) as (RevenueSummary & { error?: string }) | null
        if (!res.ok || !payload) {
          setError(payload?.error ?? 'Could not load revenue')
          setData(null)
          return
        }
        setError('')
        setData(payload)
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return
        setError('Could not load revenue')
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [range])

  const totals = data?.totals
  const effectiveRate = totals && totals.grossValue > 0
    ? ((totals.commission / totals.grossValue) * 100).toFixed(2)
    : '0.00'

  return (
    <div className="space-y-5">
      <PageHeader
        title="Revenue"
        description="Commission on closed-won leads using each project's rate and tier."
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Revenue' }]}
      />

      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => {
              setRange(option.key)
              setLoading(true)
              setError('')
            }}
            aria-pressed={range === option.key}
            className={`min-h-10 rounded-[var(--radius-xs)] border px-3 text-sm font-bold ${
              range === option.key
                ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                : 'border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <PageLoader />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={IndianRupee} label="Commission" value={formatINR(totals?.commission ?? 0)} />
            <StatCard icon={TrendingUp} label="Gross deal value" value={formatINR(totals?.grossValue ?? 0)} />
            <StatCard icon={ReceiptText} label="Closed deals" value={(totals?.deals ?? 0).toLocaleString('en-IN')} />
            <StatCard icon={Percent} label="Effective rate" value={`${effectiveRate}%`} />
          </div>

          <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 className="text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
                By project
              </h2>
            </div>

            {!data || data.projects.length === 0 ? (
              <p className="px-5 py-8 text-sm font-semibold text-[var(--text-muted)]">
                No closed-won deals with a recorded value in this range.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--surface-raised)] text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
                    <tr>
                      <th className="px-5 py-3">Project</th>
                      <th className="px-5 py-3 text-right">Deals</th>
                      <th className="px-5 py-3 text-right">Gross value</th>
                      <th className="px-5 py-3 text-right">Commission</th>
                      <th className="px-5 py-3 text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {data.projects.map((row) => (
                      <tr key={row.projectId ?? 'none'}>
                        <td className="px-5 py-3 font-semibold text-[var(--text-primary)]">{row.projectName}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-[var(--text-secondary)]">{row.deals}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-[var(--text-secondary)]">{formatINR(row.grossValue)}</td>
                        <td className="px-5 py-3 text-right font-bold tabular-nums text-[var(--text-primary)]">{formatINR(row.commission)}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-[var(--text-muted)]">
                          {row.grossValue > 0 ? `${((row.commission / row.grossValue) * 100).toFixed(2)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-xs font-semibold text-[var(--text-muted)]">
            Commission uses the project&apos;s base rate up to its tier threshold, then the tier rate above it.
            Projects without a rule fall back to the <code>commission_default</code> admin setting (0% if unset).
          </p>
        </>
      )}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof IndianRupee
  label: string
  value: string
}) {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex items-center gap-2 text-[var(--text-muted)]">
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="text-xs font-black uppercase tracking-widest">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-black tabular-nums text-[var(--text-primary)]">{value}</p>
    </div>
  )
}
