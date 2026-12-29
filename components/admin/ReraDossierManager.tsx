'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  CloudDownload,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'
import { publicSiteUrl } from '@/lib/admin-host'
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

  // Automatic MahaRERA API sync controls
  const [fetchingIds, setFetchingIds] = useState<Record<string, boolean>>({})
  const [batchStatus, setBatchStatus] = useState<{
    running: boolean
    current: number
    total: number
    currentId: string
  } | null>(null)
  const batchStopRef = useRef(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const fetchStatus = useCallback(async () => {
    const res = await adminFetch('/api/admin/rera')
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error ?? 'Failed to load RERA sync status')
    }
    return (await res.json()) as AdminReraResponse
  }, [])

  const reload = useCallback(async () => {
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
  }, [fetchStatus])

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

  const fetchOneReraId = async (
    rawId: string,
    options: { silent?: boolean } = {},
  ): Promise<{ ok: boolean; captchaBlocked?: boolean; message: string }> => {
    const reraId = rawId.trim().toUpperCase()
    if (!reraId) return { ok: false, message: 'Missing RERA ID' }

    setFetchingIds((prev) => ({ ...prev, [reraId]: true }))
    try {
      const res = await adminFetch('/api/admin/rera/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reraId }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        result?: ReraIngestResult
        source?: string
        error?: string
        message?: string
      }

      if (!res.ok || !body.result) {
        const captchaBlocked = body.error === 'captcha_required'
        const msg = body.message ?? body.error ?? 'Failed to fetch from MahaRERA'
        if (!options.silent) {
          toast.error(msg, { duration: captchaBlocked ? 7000 : 4000 })
        }
        return { ok: false, captchaBlocked, message: msg }
      }

      const msg = `Synced ${body.result.reraId} (${body.result.changesCount} change${body.result.changesCount === 1 ? '' : 's'})`
      if (!options.silent) {
        toast.success(msg)
        await reload()
      }
      return { ok: true, message: msg }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error during fetch'
      if (!options.silent) toast.error(msg)
      return { ok: false, message: msg }
    } finally {
      setFetchingIds((prev) => {
        const copy = { ...prev }
        delete copy[reraId]
        return copy
      })
    }
  }

  const handleFetchAllDue = async () => {
    const dueRows = (data?.rows ?? []).filter((r) => !r.hasDossier || r.isDueForRefresh)
    if (dueRows.length === 0) {
      toast.info('All tracked RERA IDs are already fresh (synced within 7 days).')
      return
    }

    batchStopRef.current = false
    let syncedCount = 0
    let captchaHit = false

    for (let i = 0; i < dueRows.length; i += 1) {
      if (batchStopRef.current) break
      const row = dueRows[i]
      setBatchStatus({
        running: true,
        current: i + 1,
        total: dueRows.length,
        currentId: row.reraId,
      })
      const outcome = await fetchOneReraId(row.reraId, { silent: true })
      if (outcome.ok) {
        syncedCount += 1
      } else if (outcome.captchaBlocked) {
        captchaHit = true
        toast.error(
          `Stopped after ${syncedCount} synced: MahaRERA's directory is showing a CAPTCHA. Try again shortly.`,
          { duration: 7000 },
        )
        break
      }
    }

    setBatchStatus(null)
    if (!captchaHit) {
      toast.success(`Synced ${syncedCount} of ${dueRows.length} due RERA registration(s)`)
    }
    await reload()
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

  const dueCount = (data?.summary.dueCount ?? 0) + (data?.summary.missingCount ?? 0)

  return (
    <div className="space-y-6">
      {/* Summary KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">Tracked RERA IDs</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
            {data?.summary.totalTracked ?? '-'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Across projects &amp; uploads</p>
        </div>
        <div className="rounded-[var(--radius)] border border-[var(--border)] border-l-[3px] border-l-[var(--success)] bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold text-[var(--success)]">Fresh (&le; 7 days)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
            {data?.summary.freshCount ?? '-'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Up-to-date this week</p>
        </div>
        <div className="rounded-[var(--radius)] border border-[var(--border)] border-l-[3px] border-l-[var(--warning)] bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold text-[var(--warning)]">Due for refresh</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
            {data?.summary.dueCount ?? '-'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Last synced &gt; 7 days ago</p>
        </div>
        <div className="rounded-[var(--radius)] border border-[var(--border)] border-l-[3px] border-l-[var(--danger)] bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold text-[var(--danger)]">Missing dossier</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
            {data?.summary.missingCount ?? '-'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Not captured yet</p>
        </div>
      </div>

      {/* Automatic MahaRERA API sync bar */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              MahaRERA Live Sync
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Dossiers are fetched automatically from MahaRERA&apos;s public project API with no browser capture or manual uploads. Refresh all due registrations to pull the latest filings into Supabase.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {batchStatus?.running ? (
              <button
                type="button"
                onClick={() => {
                  batchStopRef.current = true
                }}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--danger)] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:opacity-90"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop ({batchStatus.current}/{batchStatus.total}: {batchStatus.currentId})
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFetchAllDue}
                disabled={dueCount === 0 || loading}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
              >
                <CloudDownload className="h-4 w-4" aria-hidden="true" />
                Fetch all due ({dueCount})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filters + Table */}
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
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
                className={`rounded-[var(--radius-xs)] px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                  filter === tab.id
                    ? 'bg-[var(--surface-dark)] text-white'
                    : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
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
                aria-label="Search RERA ID or project"
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              aria-label="Refresh RERA table"
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {error && (
          <div className="border-b border-[var(--danger)]/30 bg-[var(--danger-light)] px-4 py-3 text-xs font-semibold text-[var(--danger)]">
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
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text-secondary)]">
                  <th className="px-4 py-3">RERA ID</th>
                  <th className="px-4 py-3">Linked projects</th>
                  <th className="px-4 py-3">Status &amp; completion</th>
                  <th className="px-4 py-3">Metrics</th>
                  <th className="px-4 py-3">Weekly sync</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredRows.map((row) => {
                  const isFetching = Boolean(fetchingIds[row.reraId])
                  return (
                    <tr key={row.reraId} className="transition-colors duration-150 hover:bg-[var(--surface-raised)]/40">
                      <td className="px-4 py-3 align-top">
                        <p className="font-mono text-xs font-bold text-[var(--text-primary)]">{row.reraId}</p>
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
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary-strong)] hover:underline"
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
                                <a
                                  href={publicSiteUrl(`/projects/${p.slug}#rera`)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-semibold text-[var(--text-primary)] hover:text-[var(--primary-strong)] hover:underline"
                                >
                                  {p.name}
                                </a>
                                {!p.isPublished && (
                                  <span className="rounded bg-[var(--surface-raised)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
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
                            <span className="inline-flex rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                              {row.status ?? 'Active'}
                            </span>
                            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                              Target: {formatReraDate(row.revisedCompletionDate)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        {row.hasDossier ? (
                          <div className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                            <p>
                              Units:{' '}
                              <strong className="font-mono text-[var(--text-primary)]">
                                {row.soldUnits ?? 0} / {row.totalUnits ?? 0}
                              </strong>{' '}
                              sold
                            </p>
                            {row.constructionPct !== null && (
                              <p>
                                Progress: <strong className="font-mono text-[var(--text-primary)]">{row.constructionPct}%</strong>
                              </p>
                            )}
                            {(row.complaintsCount > 0 || row.litigationsCount > 0) && (
                              <p className="inline-flex items-center gap-1 font-semibold text-[var(--warning)]">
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
                          <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--danger-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                            Missing
                          </span>
                        ) : row.isDueForRefresh ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--warning-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning)]">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              Due ({row.daysSinceSync}d ago)
                            </span>
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              {formatRelativeSync(row.capturedAt)} · {row.snapshotCount} snap{row.snapshotCount === 1 ? '' : 's'}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--success-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--success)]">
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
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void fetchOneReraId(row.reraId)}
                            disabled={isFetching || Boolean(batchStatus?.running)}
                            aria-label={`Fetch RERA data for ${row.reraId}`}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/30 bg-[var(--primary-light)] px-2 py-1 text-[11px] font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white disabled:opacity-50"
                          >
                            {isFetching ? (
                              <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                            ) : (
                              <CloudDownload className="h-3 w-3" aria-hidden="true" />
                            )}
                            Fetch
                          </button>
                          {row.hasDossier && (
                            <button
                              type="button"
                              onClick={() => handleDelete(row.reraId)}
                              disabled={deletingId === row.reraId}
                              aria-label={`Delete RERA dossier ${row.reraId}`}
                              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2 py-1 text-[11px] font-semibold text-[var(--danger)] transition-colors duration-150 hover:bg-[var(--danger-light)] disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
