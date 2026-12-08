'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/admin/ui/PageHeader'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import DataSourceNote from '@/components/ui/DataSourceNote'
import { adminFetch } from '@/lib/admin-fetch'
import {
  LOCALITY_INDICATOR_KEYS,
  LOCALITY_INDICATOR_LABELS,
  type LocalityIndicatorKey,
} from '@/lib/locality-scoring'

interface MetricRow {
  id: string
  locality_id: string
  indicator_key: LocalityIndicatorKey
  score: number
  value_label: string
  source: string
  updated_at: string
  stale_after_days: number
  is_stale: boolean
  localities?: { id: string; name: string } | null
}

interface StaleReport {
  id: string
  locality_name: string
  indicator_key: string | null
  note: string
  status: string
  created_at: string
}

interface LocalityOption {
  id: string
  name: string
}

export default function AdminLocalitiesPage() {
  const [metrics, setMetrics] = useState<MetricRow[]>([])
  const [staleReports, setStaleReports] = useState<StaleReport[]>([])
  const [localities, setLocalities] = useState<LocalityOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    locality_id: '',
    indicator_key: 'connectivity' as LocalityIndicatorKey,
    score: 75,
    value_label: '',
    source: '',
    updated_at: new Date().toISOString().slice(0, 10),
    stale_after_days: 90,
  })

  const load = useCallback(async () => {
    try {
      const [mRes, cRes] = await Promise.all([
        adminFetch('/api/admin/localities/metrics'),
        adminFetch('/api/admin/cities'),
      ])
      if (mRes.ok) {
        const mJson = await mRes.json()
        setMetrics(mJson.metrics ?? [])
        setStaleReports(mJson.staleReports ?? [])
      }
      if (cRes.ok) {
        const cJson = await cRes.json()
        const cities = (cJson.cities ?? []) as Array<{ id: string }>
        if (cities[0]?.id) {
          const lRes = await adminFetch(`/api/admin/localities?city_id=${cities[0].id}`)
          if (lRes.ok) {
            const lJson = await lRes.json()
            const list = (lJson.localities ?? []) as LocalityOption[]
            setLocalities(list)
            setForm((prev) => (prev.locality_id ? prev : { ...prev, locality_id: list[0]?.id ?? '' }))
          }
        }
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const submitMetric = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.locality_id || form.source.trim().length < 2) {
      toast.error('Select a locality and provide a mandatory data source.')
      return
    }
    setSaving(true)
    try {
      const res = await adminFetch('/api/admin/localities/metrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          updated_at: new Date(form.updated_at).toISOString(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not save metric')
      toast.success('Locality indicator saved with source and date')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const resolveReport = async (reportId: string) => {
    const res = await adminFetch('/api/admin/localities/metrics', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ report_id: reportId }),
    })
    if (res.ok) {
      toast.success('Stale report resolved')
      await load()
    } else {
      toast.error('Could not resolve report')
    }
  }

  return (
    <div className="max-w-6xl space-y-8">
      <PageHeader
        title="Locality Intelligence CMS"
        description="Maintain civic and market indicators with mandatory source citations, freshness dates, and advisor stale-data reports."
      />

      {/* Stale-data review queue */}
      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              Stale-Data Review Queue ({staleReports.length})
            </h2>
          </div>
          <Badge tone={staleReports.length > 0 ? 'warning' : 'success'}>
            {staleReports.length > 0 ? `${staleReports.length} open` : 'All clear'}
          </Badge>
        </div>

        {staleReports.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--text-muted)]">
            No open stale-data flags from advisors right now.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {staleReports.map((r) => (
              <li key={r.id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {r.locality_name}
                    {r.indicator_key ? ` · ${r.indicator_key}` : ''}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">{r.note}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => resolveReport(r.id)}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark resolved
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Add / update metric form */}
      <form
        onSubmit={submitMetric}
        className="grid grid-cols-1 gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 md:grid-cols-3"
      >
        <div className="md:col-span-3">
          <h2 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Update locality indicator (source &amp; date required)
          </h2>
        </div>

        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Locality
          <select
            value={form.locality_id}
            onChange={(e) => setForm({ ...form, locality_id: e.target.value })}
            className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
          >
            {localities.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Indicator
          <select
            value={form.indicator_key}
            onChange={(e) => setForm({ ...form, indicator_key: e.target.value as LocalityIndicatorKey })}
            className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
          >
            {LOCALITY_INDICATOR_KEYS.map((key) => (
              <option key={key} value={key}>{LOCALITY_INDICATOR_LABELS[key]}</option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Score (0–100)
          <input
            type="number"
            min={0}
            max={100}
            value={form.score}
            onChange={(e) => setForm({ ...form, score: Number(e.target.value) })}
            className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
          />
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Mandatory Source
          <input
            required
            type="text"
            placeholder="e.g. PMC DP 2026 / MahaRERA"
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
            className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
          />
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Last Updated Date
          <input
            required
            type="date"
            value={form.updated_at}
            onChange={(e) => setForm({ ...form, updated_at: e.target.value })}
            className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
          />
        </label>

        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Summary Label
          <input
            type="text"
            placeholder="e.g. PMC pipeline + STP"
            value={form.value_label}
            onChange={(e) => setForm({ ...form, value_label: e.target.value })}
            className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
          />
        </label>

        <div className="md:col-span-3">
          <Button type="submit" loading={saving}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Save indicator
          </Button>
        </div>
      </form>

      {/* Indicators table */}
      <section className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--surface-raised)]/60">
            <tr>
              {['Locality', 'Indicator', 'Score', 'Provenance & Freshness'].map((h) => (
                <th key={h} className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                  Loading locality indicators...
                </td>
              </tr>
            ) : metrics.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                  No custom locality indicators entered yet. Add your first sourced indicator above.
                </td>
              </tr>
            ) : (
              metrics.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-bold text-[var(--text-primary)]">
                    {m.localities?.name ?? m.locality_id}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">
                    {LOCALITY_INDICATOR_LABELS[m.indicator_key] ?? m.indicator_key}
                  </td>
                  <td className="px-4 py-3 font-extrabold tabular-nums text-[var(--text-primary)]">
                    {m.score}/100
                  </td>
                  <td className="px-4 py-3">
                    <DataSourceNote source={m.source} updatedAt={m.updated_at} stale={m.is_stale} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
