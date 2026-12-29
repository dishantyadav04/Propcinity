'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudDownload,
  Copy,
  ExternalLink,
  FileJson,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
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

interface CaptureJobState {
  jobId: string
  reraId: string
  status: 'running' | 'ingesting' | 'done' | 'error'
  logs: string[]
  error: string | null
  ingestResult: ReraIngestResult | null
}

type StatusFilter = 'all' | 'attention' | 'fresh'

export default function ReraDossierManager() {
  const [data, setData] = useState<AdminReraResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<StatusFilter>('all')

  // Direct fetch controls
  const [manualReraId, setManualReraId] = useState('')
  const [fetchingIds, setFetchingIds] = useState<Record<string, boolean>>({})
  const [batchStatus, setBatchStatus] = useState<{
    running: boolean
    current: number
    total: number
    currentId: string
  } | null>(null)
  const batchStopRef = useRef(false)

  // Local interactive Chromium capture job + Chrome extension bridge
  const [captureJob, setCaptureJob] = useState<CaptureJobState | null>(null)
  const [startingCapture, setStartingCapture] = useState(false)
  const [extensionVersion, setExtensionVersion] = useState<string | null>(null)
  const [showExtensionGuide, setShowExtensionGuide] = useState(false)

  // JSON upload fallback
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

  // Detect Propcinity MahaRERA Sync Chrome Extension & listen for synced dossiers
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return
      const msg = event.data as
        | { type?: string; version?: string; result?: ReraIngestResult; ok?: boolean; error?: string }
        | null
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'PROPCINITY_RERA_EXT_READY') {
        setExtensionVersion(msg.version ?? '1.0.0')
        setShowExtensionGuide(false)
      } else if (msg.type === 'PROPCINITY_RERA_SYNCED' && msg.result) {
        const r = msg.result
        toast.success(
          `Synced ${r.reraId} via Chrome Extension (${r.changesCount} change${r.changesCount === 1 ? '' : 's'})`,
        )
        void reload()
      } else if (msg.type === 'PROPCINITY_RERA_CAPTURE_OPENED' && !msg.ok) {
        toast.error(msg.error ?? 'Extension could not open MahaRERA tab')
      }
    }

    window.addEventListener('message', onMessage)
    window.postMessage({ type: 'PROPCINITY_RERA_EXT_PING' }, window.location.origin)
    return () => window.removeEventListener('message', onMessage)
  }, [reload])

  // Poll active local capture job until done/error
  useEffect(() => {
    if (!captureJob || (captureJob.status !== 'running' && captureJob.status !== 'ingesting')) {
      return
    }
    let alive = true
    const timer = setInterval(async () => {
      try {
        const res = await adminFetch(
          `/api/admin/rera/capture-local?jobId=${encodeURIComponent(captureJob.jobId)}`,
        )
        if (!res.ok) return
        const next = (await res.json()) as CaptureJobState
        if (!alive) return
        setCaptureJob(next)
        if (next.status === 'done') {
          toast.success(
            `Captured & saved ${next.ingestResult?.reraId ?? next.reraId} to Supabase`,
          )
          void reload()
        } else if (next.status === 'error') {
          toast.error(next.error ?? 'Browser capture failed')
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 1500)

    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [captureJob, reload])

  const fetchOneReraId = async (
    rawId: string,
    options: { silent?: boolean } = {},
  ): Promise<{ ok: boolean; captchaBlocked?: boolean; message: string }> => {
    const reraId = rawId.trim().toUpperCase()
    if (!reraId) return { ok: false, message: 'Enter a RERA ID first' }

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
          `Stopped after ${syncedCount} synced: MahaRERA requested a CAPTCHA. Use "Capture in Browser" on localhost or upload JSON.`,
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

  const startBrowserCapture = async (reraId?: string, officialUrl?: string | null) => {
    const cleanId = reraId?.trim().toUpperCase() || ''

    // 1. If the Chrome Extension is connected, use it (works on BOTH production and localhost!).
    if (extensionVersion) {
      window.postMessage(
        {
          type: 'PROPCINITY_RERA_OPEN_CAPTURE',
          requestId: String(Date.now()),
          reraId: cleanId,
          officialUrl: officialUrl || '',
        },
        window.location.origin,
      )
      toast.info(
        cleanId
          ? `Opened MahaRERA for ${cleanId}. Solve CAPTCHA, open View Details, then click "Walk Tabs & Sync to Propcinity".`
          : 'Opened MahaRERA. Solve CAPTCHA, open View Details, then click "Walk Tabs & Sync to Propcinity".',
        { duration: 6000 },
      )
      return
    }

    // 2. On production without the extension installed, show the 1-minute Chrome extension install guide.
    const host = typeof window !== 'undefined' ? window.location.hostname : ''
    const isLocal = host === 'localhost' || host === 'admin.localhost' || host === '127.0.0.1' || host === '::1'
    if (!isLocal) {
      setShowExtensionGuide(true)
      toast.info('Install the Propcinity Chrome Extension (1 min) to capture full MahaRERA tabs on production.')
      return
    }

    // 3. Localhost fallback: spawn local Playwright Chromium via /api/admin/rera/capture-local.
    setStartingCapture(true)
    try {
      const res = await adminFetch('/api/admin/rera/capture-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reraId: cleanId || undefined,
          officialUrl: officialUrl || undefined,
        }),
      })
      const body = (await res.json().catch(() => ({}))) as CaptureJobState & {
        error?: string
        message?: string
      }
      if (!res.ok || !body.jobId) {
        toast.error(body.message ?? body.error ?? 'Could not start local browser capture', {
          duration: 6000,
        })
        return
      }
      setCaptureJob(body)
      toast.info('Chromium opened. Complete the CAPTCHA in the browser window to auto-save to Supabase.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start browser capture')
    } finally {
      setStartingCapture(false)
    }
  }

  const cancelLocalCapture = async () => {
    if (!captureJob) return
    await adminFetch(
      `/api/admin/rera/capture-local?jobId=${encodeURIComponent(captureJob.jobId)}`,
      { method: 'DELETE' },
    ).catch(() => {})
    setCaptureJob((prev) =>
      prev ? { ...prev, status: 'error', error: 'Capture cancelled by admin.' } : null,
    )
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

  const dueCount = (data?.summary.dueCount ?? 0) + (data?.summary.missingCount ?? 0)
  const isCaptureActive =
    captureJob?.status === 'running' || captureJob?.status === 'ingesting'

  const cliSnippet = `node scripts/capture-maharera.mjs --upload P52100018788`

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

      {/* Direct Fetch & Browser Capture Bar */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Direct MahaRERA Fetch &amp; Sync to Database
              </h2>
              {extensionVersion ? (
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--success-light)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--success)]">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Chrome Extension Connected (v{extensionVersion})
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowExtensionGuide((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                >
                  <Globe className="h-3 w-3" aria-hidden="true" />
                  Setup Chrome Extension (for Production)
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Click <strong>Fetch Now</strong> to pull directly from MahaRERA (or a configured vendor API), or click <strong>Capture in Browser</strong> to open MahaRERA in Chrome, solve the CAPTCHA yourself, and sync all 9 tabs directly into Supabase.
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

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (manualReraId.trim()) {
              void fetchOneReraId(manualReraId).then((res) => {
                if (res.ok) setManualReraId('')
              })
            }
          }}
          className="mt-4 flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={manualReraId}
            onChange={(e) => setManualReraId(e.target.value)}
            placeholder="Enter MahaRERA ID (e.g. P52100018788)"
            aria-label="MahaRERA ID to fetch"
            className="min-w-[220px] flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none sm:max-w-xs"
          />
          <button
            type="submit"
            disabled={!manualReraId.trim() || Boolean(fetchingIds[manualReraId.trim().toUpperCase()])}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
          >
            {fetchingIds[manualReraId.trim().toUpperCase()] ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Fetch now
          </button>
          <button
            type="button"
            onClick={() => void startBrowserCapture(manualReraId)}
            disabled={startingCapture || isCaptureActive}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/40 bg-[var(--primary-light)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white disabled:opacity-50"
          >
            {startingCapture ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Capture in browser (Full tabs)
          </button>
        </form>

        {/* One-time Chrome Extension Setup Guide (for Production browser capture) */}
        {showExtensionGuide && !extensionVersion && (
          <div className="mt-4 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-raised)] p-4 text-xs text-[var(--text-primary)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">
                Install the Propcinity MahaRERA Sync Chrome Extension (One-Time Setup)
              </p>
              <button
                type="button"
                onClick={() => setShowExtensionGuide(false)}
                className="text-[11px] font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Hide
              </button>
            </div>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-[var(--text-secondary)]">
              <li>
                Open <code className="rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono">chrome://extensions</code> in Chrome and enable <strong>Developer mode</strong> (top right).
              </li>
              <li>
                Click <strong>Load unpacked</strong> and select the folder <code className="rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono">extensions/propcinity-rera-capture</code> from this repo.
              </li>
              <li>
                Refresh this <code className="rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono">/rera</code> page. The green <strong>Chrome Extension Connected</strong> badge will appear, and clicking <strong>Capture in browser</strong> will sync full 9-tab MahaRERA dossiers straight to production Supabase.
              </li>
            </ol>
          </div>
        )}

        {/* Live local browser capture status & logs */}
        {captureJob && (
          <div className="mt-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                {isCaptureActive ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-[var(--primary-strong)]" aria-hidden="true" />
                ) : captureJob.status === 'done' ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-[var(--danger)]" aria-hidden="true" />
                )}
                <span className="font-bold text-[var(--text-primary)]">
                  Browser capture {captureJob.reraId ? `(${captureJob.reraId})` : ''}:{' '}
                  <span className="font-mono">{captureJob.status}</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isCaptureActive ? (
                  <button
                    type="button"
                    onClick={cancelLocalCapture}
                    className="rounded border border-[var(--danger)]/30 bg-[var(--danger-light)] px-2.5 py-1 text-[11px] font-semibold text-[var(--danger)] hover:opacity-90"
                  >
                    Cancel capture
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCaptureJob(null)}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
            {captureJob.error && (
              <p className="mt-2 text-xs font-semibold text-[var(--danger)]">{captureJob.error}</p>
            )}
            {captureJob.logs.length > 0 && (
              <pre className="mt-2 max-h-40 overflow-y-auto rounded border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {captureJob.logs.slice(-15).join('\n')}
              </pre>
            )}
          </div>
        )}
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
                          <button
                            type="button"
                            onClick={() => void startBrowserCapture(row.reraId, row.officialUrl)}
                            disabled={startingCapture || isCaptureActive}
                            aria-label={`Capture full MahaRERA tabs in browser for ${row.reraId}`}
                            title={
                              extensionVersion
                                ? 'Opens MahaRERA in Chrome. Solve CAPTCHA and click Sync to save all 9 tabs to Supabase'
                                : 'Opens MahaRERA browser capture (install Chrome extension for production, or runs local Chromium on localhost)'
                            }
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:opacity-50"
                          >
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            Browser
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

      {/* Upload JSON & Weekly CLI Fallback */}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Upload MahaRERA capture JSON
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Have saved capture JSON files (for example from a remote or offline capture)? Upload one or more files here to sync into Supabase and compute weekly diffs.
              </p>
            </div>
            <FileJson className="h-5 w-5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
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
              className={`inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] ${
                uploading ? 'pointer-events-none opacity-60' : ''
              }`}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploading ? 'Ingesting JSON files...' : 'Select capture JSON file(s)'}
            </label>
          </div>

          {uploadLog.length > 0 && (
            <div className="mt-4 space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs">
              {uploadLog.map((entry, idx) => (
                <div key={`${entry.file}-${idx}`} className="flex items-start gap-2">
                  {entry.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                  )}
                  <span className="font-mono font-semibold text-[var(--text-primary)]">{entry.file}:</span>
                  <span className={entry.ok ? 'text-[var(--text-secondary)]' : 'text-[var(--danger)]'}>
                    {entry.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Weekly CLI push</h2>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(cliSnippet)
                toast.success('Copied CLI capture command')
              }}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--primary-strong)]"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copy
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Or run from your terminal with <code className="font-mono text-[var(--text-primary)]">RERA_INGEST_TOKEN</code> set in <code className="font-mono text-[var(--text-primary)]">.env.local</code>:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {cliSnippet}
          </pre>
        </div>
      </div>
    </div>
  )
}
