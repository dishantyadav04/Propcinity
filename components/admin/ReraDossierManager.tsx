'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileJson,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'
import { formatReraDate, formatRelativeSync } from '@/lib/rera/format'
import type { ReraAdminRow, ReraIngestResult } from '@/services/rera-dossiers'

interface AdminReraResponse {
  rows: ReraAdminRow[]
  summary: {
    totalTracked: number
    freshCount: number
    dueCount: number
    missingCount: number
  }
}

type StatusFilter = 'all' | 'attention' | 'fresh'

export default function ReraDossierManager() {
  const [data, setData] = useState<AdminReraResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [uploading, setUploading] = useState(false)
  const [uploadLog, setUploadLog] = useState<Array<{ file: string; ok: boolean; message: string }>>([])
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchStatus = useCallback(async () => {
    const res = await adminFetch('/api/admin/rera')
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error ?? 'Failed to load RERA sync status')
    }
    return (await res.json()) as AdminReraResponse
  }, [])

  useEffect(() => {
    let alive = true
    fetchStatus()
      .then((payload) => {
        if (!alive) return
        setData(payload)
        setError(null)
      })
      .catch((err) => {
        if (!alive) return
        setError(err instanceof Error ? err.message : 'Failed to load RERA sync status')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [fetchStatus])

  const reload = async () => {
    setLoading(true)
    try {
      const payload = await fetchStatus()
      setData(payload)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh RERA sync status')
    } finally {
      setLoading(false)
    }
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    const results: Array<{ file: string; ok: boolean; message: string }> = []

    for (const file of Array.from(files)) {
      try {
        const text = await file.text()
        const json = JSON.parse(text) as Record<string, unknown>
        if (!json.source) {
          json.source = 'admin-upload'
        }
        const res = await adminFetch('/api/admin/rera/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(json),
        })
        const body = (await res.json().catch(() => ({}))) as {
          result?: ReraIngestResult
          error?: string
        }
        if (!res.ok || !body.result) {
          results.push({ file: file.name, ok: false, message: body.error ?? 'Upload failed' })
        } else {
          const r = body.result
          const verb = r.status === 'promoted' ? 'Synced' : 'Archived older snapshot for'
          results.push({
            file: file.name,
            ok: true,
            message: `${verb} ${r.reraId} (${r.changesCount} change${r.changesCount === 1 ? '' : 's'}, ${r.snapshotCount} snapshot${r.snapshotCount === 1 ? '' : 's'})`,
          })
        }
      } catch (err) {
        results.push({
          file: file.name,
          ok: false,
          message: err instanceof Error ? err.message : 'Invalid JSON file',
        })
      }
    }

    setUploadLog(results)
    setUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''

    const okCount = results.filter((r) => r.ok).length
    if (okCount > 0) {
      toast.success(`Synced ${okCount} of ${results.length} RERA file${results.length === 1 ? '' : 's'}`)
      await reload()
    } else {
      toast.error('None of the uploaded files could be ingested')
    }
  }

  const handleDelete = async (reraId: string) => {
    if (!window.confirm(`Remove stored RERA dossier and snapshot history for ${reraId}?`)) return
    setDeletingId(reraId)
    try {
      const res = await adminFetch(`/api/admin/rera?reraId=${encodeURIComponent(reraId)}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? 'Delete failed')
      }
      toast.success(`Deleted RERA dossier ${reraId}`)
      await reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete dossier')
    } finally {
      setDeletingId(null)
    }
  }

  const filteredRows = useMemo(() => {
    const rows = data?.rows ?? []
    const q = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter === 'attention' && row.hasDossier && !row.isDueForRefresh) return false
      if (filter === 'fresh' && (!row.hasDossier || row.isDueForRefresh)) return false
      if (!q) return true
      return (
        row.reraId.toLowerCase().includes(q) ||
        (row.projectName ?? '').toLowerCase().includes(q) ||
        row.projects.some((p) => p.name.toLowerCase().includes(q))
      )
    })
  }, [data, filter, search])

  const cliSnippet = `curl -X POST https://your-domain.com/api/admin/rera/ingest -H "Authorization: Bearer $RERA_INGEST_TOKEN" -H "Content-Type: application/json" --data-binary @P52100000001.json`

  return (
    <div className="space-y-6">
      {/* Summary KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Tracked RERA IDs</p>
          <p className="mt-1 text-2xl font-black text-[var(--text-primary)]">
            {data?.summary.totalTracked ?? '—'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Across projects &amp; uploads</p>
        </div>
        <div className="rounded-[var(--radius)] border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Fresh (&le; 7 days)</p>
          <p className="mt-1 text-2xl font-black text-emerald-900">
            {data?.summary.freshCount ?? '—'}
          </p>
          <p className="mt-0.5 text-xs text-emerald-700">Up-to-date this week</p>
        </div>
        <div className="rounded-[var(--radius)] border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Due for Refresh</p>
          <p className="mt-1 text-2xl font-black text-amber-900">
            {data?.summary.dueCount ?? '—'}
          </p>
          <p className="mt-0.5 text-xs text-amber-800">Last synced &gt; 7 days ago</p>
        </div>
        <div className="rounded-[var(--radius)] border border-rose-200 bg-rose-50/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-rose-700">Missing Dossier</p>
          <p className="mt-1 text-2xl font-black text-rose-900">
            {data?.summary.missingCount ?? '—'}
          </p>
          <p className="mt-0.5 text-xs text-rose-700">Not captured yet</p>
        </div>
      </div>

      {/* Upload & Weekly CLI Card */}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-white p-5 lg:col-span-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[var(--text-primary)]">
                Upload Weekly MahaRERA Capture JSON
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Select one or more PropLedger capture JSON files (for example from your weekly Playwright session). Snapshots are diffed automatically against the previous week.
              </p>
            </div>
            <FileJson className="h-5 w-5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              multiple
              onChange={(e) => handleFiles(e.target.files)}
              className="hidden"
              id="rera-json-upload"
            />
            <label
              htmlFor="rera-json-upload"
              className={`inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90 ${
                uploading ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploading ? 'Ingesting JSON files...' : 'Select Capture JSON File(s)'}
            </label>
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-white px-3 py-2 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh list
            </button>
          </div>

          {uploadLog.length > 0 && (
            <div className="mt-4 space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs">
              {uploadLog.map((entry, idx) => (
                <div key={`${entry.file}-${idx}`} className="flex items-start gap-2">
                  {entry.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                  )}
                  <span className="font-mono font-semibold text-[var(--text-primary)]">{entry.file}:</span>
                  <span className={entry.ok ? 'text-[var(--text-secondary)]' : 'text-rose-700'}>
                    {entry.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--text-primary)]">Weekly CLI Push</h2>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(cliSnippet)
                toast.success('Copied CLI ingest command')
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-white px-2 py-1 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--primary)]"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copy
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Set <code className="font-mono text-[var(--text-primary)]">RERA_INGEST_TOKEN</code> in your environment to push weekly captures straight from your local capture script:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-[var(--radius-xs)] border border-[var(--border)] bg-white p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {cliSnippet}
          </pre>
        </div>
      </div>

      {/* Filters + Table */}
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'attention', label: 'Due / Missing' },
                { id: 'fresh', label: 'Fresh' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  filter === tab.id
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search RERA ID or project..."
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">Loading RERA sync status...</div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">
            No RERA registrations match this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3">RERA ID</th>
                  <th className="px-4 py-3">Linked Project(s)</th>
                  <th className="px-4 py-3">Status &amp; Completion</th>
                  <th className="px-4 py-3">Metrics</th>
                  <th className="px-4 py-3">Weekly Sync</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredRows.map((row) => (
                  <tr key={row.reraId} className="hover:bg-[var(--surface-raised)]/40">
                    <td className="px-4 py-3 align-top">
                      <p className="font-mono text-xs font-black text-[var(--text-primary)]">{row.reraId}</p>
                      {row.projectName && (
                        <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-[var(--text-muted)]">
                          {row.projectName}
                        </p>
                      )}
                      {row.officialUrl && (
                        <a
                          href={row.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline"
                        >
                          MahaRERA <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      {row.projects.length > 0 ? (
                        <div className="space-y-1">
                          {row.projects.map((p) => (
                            <div key={p.id} className="flex items-center gap-1.5">
                              <Link
                                href={`/projects/${p.slug}#rera`}
                                target="_blank"
                                className="font-semibold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                              >
                                {p.name}
                              </Link>
                              {!p.isPublished && (
                                <span className="rounded bg-[var(--surface-raised)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                                  Draft
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">Unlinked capture</span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      {row.hasDossier ? (
                        <div>
                          <span className="inline-flex rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
                            {row.status ?? 'Active'}
                          </span>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                            Target: {formatReraDate(row.revisedCompletionDate)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      {row.hasDossier ? (
                        <div className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                          <p>
                            Units:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {row.soldUnits ?? 0} / {row.totalUnits ?? 0}
                            </strong>{' '}
                            sold
                          </p>
                          {row.constructionPct !== null && (
                            <p>
                              Progress: <strong className="text-[var(--text-primary)]">{row.constructionPct}%</strong>
                            </p>
                          )}
                          {(row.complaintsCount > 0 || row.litigationsCount > 0) && (
                            <p className="inline-flex items-center gap-1 font-semibold text-amber-800">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              {row.complaintsCount} complaints · {row.litigationsCount} litigations
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">No data yet</span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      {!row.hasDossier ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                          Missing
                        </span>
                      ) : row.isDueForRefresh ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            Due ({row.daysSinceSync}d ago)
                          </span>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                            {formatRelativeSync(row.capturedAt)} · {row.snapshotCount} snap{row.snapshotCount === 1 ? '' : 's'}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Fresh ({row.daysSinceSync ?? 0}d ago)
                          </span>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                            {formatRelativeSync(row.capturedAt)} · {row.snapshotCount} snap{row.snapshotCount === 1 ? '' : 's'}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right align-top">
                      {row.hasDossier && (
                        <button
                          type="button"
                          onClick={() => handleDelete(row.reraId)}
                          disabled={deletingId === row.reraId}
                          aria-label={`Delete RERA dossier ${row.reraId}`}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
