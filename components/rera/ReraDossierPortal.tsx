'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react'
import type { ProjectDossier } from '@/lib/rera/types'
import { SAMPLE_PROJECT_OPTIONS } from '@/lib/rera/sample-project-list'
import {
  computePossessionDelta,
  formatDate,
  formatNumber,
  formatRelativeSync,
} from '@/lib/rera/format'
import { parseMahaReraNumber } from '@/lib/rera/rera-id'
import { isSnapshotFresh } from '@/lib/rera/snapshot-freshness'
import {
  getPortalLookupCache,
  putPortalLookupCache,
  type PortalLookupPayload,
} from '@/lib/rera/portal-lookup-cache'
import { DisclosureTabs, type DisclosureTabId } from '@/components/rera/DisclosureTabs'
import type { PublishedProjectReraMatch } from '@/services/projects'
import type { RecentReraDossierItem } from '@/services/rera-dossiers'

interface ReraDossierPortalProps {
  initialProject?: ProjectDossier | null
  initialPropcinityProject?: PublishedProjectReraMatch | null
  initialQuery?: string
  initialTab?: DisclosureTabId
  initialError?: string | null
  recentDossiers?: RecentReraDossierItem[]
}

export function ReraDossierPortal({
  initialProject = null,
  initialPropcinityProject = null,
  initialQuery = '',
  initialTab,
  initialError = null,
  recentDossiers = [],
}: ReraDossierPortalProps) {
  const [project, setProject] = useState<ProjectDossier | null>(initialProject)
  const [propcinityProject, setPropcinityProject] = useState<PublishedProjectReraMatch | null>(
    initialPropcinityProject,
  )
  const [searchQuery, setSearchQuery] = useState(initialProject?.reraId ?? initialQuery)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchMode, setSearchMode] = useState<'lookup' | 'refresh' | 'auto' | null>(null)
  const [searchError, setSearchError] = useState<string | null>(initialError)
  const [searchMatches, setSearchMatches] = useState<
    Array<{ reraId: string; name: string; promoter: string; district: string }>
  >([])
  const [lookupNotice, setLookupNotice] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState(false)
  const [copiedShare, setCopiedShare] = useState(false)

  const lookupSeqRef = useRef(0)
  const lookupAbortRef = useRef<AbortController | null>(null)
  const lastAutoLookupRef = useRef((initialProject?.reraId ?? '').toUpperCase())
  const autoRefreshedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!initialTab || !initialProject) return
    const timer = window.setTimeout(() => {
      document
        .getElementById('section-disclosures')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 140)
    return () => window.clearTimeout(timer)
  }, [initialTab, initialProject])

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort()
    }
  }, [])

  const runLookup = useCallback(
    async (rawQuery: string, options: { refresh?: boolean; auto?: boolean } = {}) => {
      const q = rawQuery.trim()
      if (q.length < 3) {
        setSearchError('Enter at least 3 characters (a Maharashtra RERA ID or project name).')
        return
      }
      lookupAbortRef.current?.abort()
      const controller = new AbortController()
      lookupAbortRef.current = controller

      const seq = ++lookupSeqRef.current

      const applyLookupData = (data: PortalLookupPayload) => {
        if (!data.project) return
        const nextProject = data.project
        setProject(nextProject)
        setPropcinityProject((data.propcinityProject ?? null) as PublishedProjectReraMatch | null)
        lastAutoLookupRef.current = nextProject.reraId.toUpperCase()
        setSearchQuery((current) => {
          const trimmed = current.trim()
          return trimmed.length === 0 || trimmed.toUpperCase() === q.toUpperCase()
            ? nextProject.reraId
            : current
        })
        setSearchMatches(Array.isArray(data.matches) ? data.matches : [])

        if (data.source === 'maharera_public_api' && typeof data.endpointCount === 'number') {
          setLookupNotice(
            `Live MahaRERA sync complete — ${data.endpointCount} statutory sections loaded.`,
          )
        } else if (options.auto && data.source === 'maharera_captured') {
          setLookupNotice(
            `Live refresh is unavailable right now — showing the stored snapshot from ${formatRelativeSync(nextProject.lastSyncedAt)}.`,
          )
        } else {
          setLookupNotice(null)
        }

        window.history.replaceState(null, '', `/rera/${encodeURIComponent(nextProject.reraId)}`)
      }

      if (!options.refresh) {
        const cached = getPortalLookupCache(q)
        if (cached) {
          setSearchError(null)
          applyLookupData(cached)
          return
        }
      }

      setSearchLoading(true)
      setSearchMode(options.refresh ? 'refresh' : options.auto ? 'auto' : 'lookup')
      setSearchError(null)

      try {
        const res = await fetch(
          `/api/lookup?q=${encodeURIComponent(q)}${options.refresh ? '&refresh=1' : ''}`,
          { signal: controller.signal },
        )
        const data = await res.json().catch(() => ({}))
        if (seq !== lookupSeqRef.current) return

        if (!res.ok) {
          if (options.auto) {
            setLookupNotice(
              data.message ||
                'Live refresh is unavailable right now — showing the stored snapshot.',
            )
            return
          }
          setSearchError(data.message || 'Lookup failed. Check the RERA number and try again.')
          setSearchMatches([])
          setLookupNotice(null)
          return
        }

        if (data.project) {
          const payload = data as PortalLookupPayload
          applyLookupData(payload)
          putPortalLookupCache(q, payload)
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        if (seq === lookupSeqRef.current && !options.auto) {
          setSearchError('Network error contacting the MahaRERA lookup API.')
        }
      } finally {
        if (seq === lookupSeqRef.current) {
          setSearchLoading(false)
          setSearchMode(null)
        }
      }
    },
    [],
  )

  // Auto-lookup when a valid full Maharashtra RERA ID is typed or pasted.
  const autoReraId = parseMahaReraNumber(searchQuery)
  useEffect(() => {
    if (!autoReraId) return
    if (project && autoReraId === project.reraId.toUpperCase()) return
    if (lastAutoLookupRef.current === autoReraId) return
    const timer = window.setTimeout(() => {
      lastAutoLookupRef.current = autoReraId
      void runLookup(autoReraId)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [autoReraId, project, runLookup])

  // Background freshness refresh for stale stored snapshots.
  useEffect(() => {
    if (!project || project.isSampleData) return
    if (isSnapshotFresh(project.lastSyncedAt, Date.now(), project.fieldCompleteness)) return
    const token = `${project.reraId}:${project.lastSyncedAt ?? ''}`
    if (autoRefreshedRef.current === token) return
    autoRefreshedRef.current = token
    const timer = window.setTimeout(() => {
      void runLookup(project.reraId, { auto: true })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [project, runLookup])

  useEffect(() => {
    if (!project) return
    document.title = `${project.name} (${project.reraId}) — Propcinity RERA Dossier`
  }, [project])

  function handleSubmit(e: React.FormEvent, overrideQuery?: string) {
    e.preventDefault()
    void runLookup(overrideQuery ?? searchQuery)
  }

  function handleCopyReraId() {
    if (!project) return
    navigator.clipboard?.writeText(project.reraId)
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1800)
  }

  function handleShare() {
    if (!project) return
    const shareText = `${project.name} (${project.reraId}) — Propcinity RERA Dossier`
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(`${shareText} — ${window.location.href}`)
      setCopiedShare(true)
      window.setTimeout(() => setCopiedShare(false), 1800)
    }
  }

  const otherMatches = searchMatches
    .filter((m) => !project || m.reraId.toUpperCase() !== project.reraId.toUpperCase())
    .slice(0, 6)

  const possession = project
    ? computePossessionDelta(project.originalCompletionDate, project.revisedCompletionDate)
    : null
  const isPartial = project?.fieldCompleteness === 'partial'
  const totalUnitsKnown = project ? !(isPartial && project.totalUnits === 0) : false
  const soldPct =
    project && project.totalUnits > 0 ? Math.round((project.soldUnits / project.totalUnits) * 100) : 0
  const unsoldUnits = project ? Math.max(0, project.totalUnits - project.soldUnits) : 0
  const escalatedCount = project ? project.complaints.filter((c) => c.isEscalated).length : 0
  const injunctionCount = project ? project.litigations.filter((l) => l.injunctionPassed).length : 0

  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Hero + RERA Number Lookup Bar */}
        <section className="rounded-card border border-line bg-surface p-5 shadow-pc-sm sm:p-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-xs border border-brand-strong/25 bg-brand-light px-2.5 py-1 font-mono text-[11px] font-semibold text-brand-strong">
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                Live MahaRERA Verification
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Check Any Maharashtra RERA Project
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
                Enter any MahaRERA registration number or project name — even for projects not listed on Propcinity.in — to inspect construction milestones, unit sales, escrow bank, documents, complaints, and court cases.
              </p>
            </div>
            {project && (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-ink"
                >
                  <Share2 className="h-3.5 w-3.5 text-brand-strong" aria-hidden="true" />
                  {copiedShare ? 'Link Copied' : 'Share Dossier'}
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter MahaRERA ID (e.g. P52100018529 or PR1260002400020) or project name..."
                aria-label="Enter a Maharashtra RERA number or project name"
                className="w-full rounded-xs border border-line-strong bg-paper py-2.5 pl-10 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand-strong focus:bg-surface focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xs bg-brand-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
            >
              {searchLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Fetching Dossier…
                </>
              ) : (
                <>
                  Check RERA Dossier
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {searchLoading && (
            <p className="mt-3 flex items-start gap-2 text-xs text-ink-muted">
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-brand-strong" aria-hidden="true" />
              <span>
                {searchMode === 'refresh' || searchMode === 'auto'
                  ? 'Refreshing latest filings directly from MahaRERA — usually 5–15 seconds.'
                  : 'Fetching statutory sections directly from MahaRERA — overview, construction, buildings, sales, financials, legal, professionals, and complaints.'}
              </span>
            </p>
          )}
          {!searchLoading && lookupNotice && (
            <p className="mt-2.5 text-xs font-medium text-status-success">{lookupNotice}</p>
          )}
          {searchError && (
            <p className="mt-2.5 text-xs font-medium text-status-danger">{searchError}</p>
          )}

          {otherMatches.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3 text-xs">
              <span className="text-ink-muted">Other matches:</span>
              {otherMatches.map((m) => (
                <button
                  key={m.reraId}
                  type="button"
                  onClick={(ev) => handleSubmit(ev, m.reraId)}
                  className="rounded-xs border border-line bg-paper px-2.5 py-1 font-mono text-[11px] text-ink transition-colors hover:border-brand-strong hover:text-brand-strong"
                >
                  {m.name} ({m.reraId})
                </button>
              ))}
            </div>
          )}

          {/* Quick-try pills when browsing or switching */}
          {!project && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-xs">
              <span className="font-medium text-ink-muted">Try a RERA ID:</span>
              {(recentDossiers.length > 0
                ? recentDossiers.slice(0, 4).map((d) => ({ reraId: d.reraId, name: d.projectName }))
                : SAMPLE_PROJECT_OPTIONS.map((p) => ({ reraId: p.reraId, name: p.name }))
              ).map((item) => (
                <button
                  key={item.reraId}
                  type="button"
                  onClick={(ev) => {
                    setSearchQuery(item.reraId)
                    handleSubmit(ev, item.reraId)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xs border border-line bg-paper px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-brand-strong hover:text-brand-strong"
                >
                  <span className="font-mono text-[11px] font-semibold">{item.reraId}</span>
                  {item.name && item.name !== item.reraId && (
                    <span className="max-w-[140px] truncate text-ink-muted">· {item.name}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Empty Landing State before a RERA number is loaded */}
        {!project && !searchLoading && (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-card border border-line bg-surface p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xs bg-brand-light text-brand-strong">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-base font-bold text-ink">
                Construction &amp; Inventory Reality
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                Inspect Form 1 architect-certified tower progress, sanctioned vs proposed floors, parking schedule, and actual sold vs unsold units.
              </p>
            </div>
            <div className="rounded-card border border-line bg-surface p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xs bg-brand-light text-brand-strong">
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-base font-bold text-ink">
                Escrow Bank, Costs &amp; Documents
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                Review Form 2/3 estimated vs incurred construction costs, the 70% RERA escrow bank, CERSAI encumbrances, and statutory filings.
              </p>
            </div>
            <div className="rounded-card border border-line bg-surface p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xs bg-brand-light text-brand-strong">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="mt-3 font-display text-base font-bold text-ink">
                Delays, Complaints &amp; Litigations
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                Spot original vs revised possession extensions, MahaRERA buyer complaints, escalated warrants, and declared court injunctions.
              </p>
            </div>
          </section>
        )}

        {/* Propcinity Listing Bridge Banner (when project exists on Propcinity.in) */}
        {project && propcinityProject && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-brand-strong/30 bg-brand-light px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <p className="text-xs font-bold text-brand-strong">
                Listed on Propcinity.in
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                <strong className="font-semibold text-ink">{propcinityProject.name}</strong>
                {propcinityProject.location ? ` (${propcinityProject.location})` : ''} has full pricing, floor plans, Pick Score, and home loan analysis on Propcinity.
              </p>
            </div>
            <Link
              href={`${propcinityProject.path}#rera`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xs bg-brand-strong px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              View Project on Propcinity
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {/* External Record Banner (when project is NOT listed on Propcinity.in) */}
        {project && !propcinityProject && !project.isSampleData && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-surface px-4 py-2.5 text-xs text-ink-secondary">
            <span>
              <strong className="font-semibold text-ink">External MahaRERA Record:</strong> This project is not listed on Propcinity.in yet — showing its live official statutory dossier from MahaRERA.
            </span>
            <Link
              href="/explore"
              className="font-semibold text-brand-strong hover:underline"
            >
              Browse Propcinity projects →
            </Link>
          </div>
        )}

        {project?.isSampleData && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-brand-strong/25 bg-brand-light px-4 py-2.5 text-xs text-brand-strong">
            <span>
              <strong>Preview Dossier:</strong> Showing sample Pune data. Enter any real Maharashtra RERA number above to pull live official MahaRERA records.
            </span>
            <span className="font-mono font-semibold">{project.reraId}</span>
          </div>
        )}

        {/* Full 9-Tab RERA Statutory Dossier Card */}
        {project && possession && (
          <section className="rounded-card border border-line bg-surface p-5 shadow-pc-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <div className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-brand-strong" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    {project.name}
                  </h2>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brand-strong" aria-hidden="true" />
                    {[project.address.locality, project.address.taluka, project.address.district]
                      .filter((v, idx, arr) => v && v !== '—' && arr.indexOf(v) === idx)
                      .join(', ') || 'Maharashtra'}
                    {project.address.pincode && project.address.pincode !== '—'
                      ? ` — ${project.address.pincode}`
                      : ''}
                  </span>
                  <span>·</span>
                  <span>{project.builderBrand || project.promoterRawName}</span>
                </p>
              </div>
            </div>

            {/* Identity & Sync Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-paper px-4 py-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-medium text-ink-muted">RERA No.</span>
                <span className="font-mono text-sm font-semibold text-ink">{project.reraId}</span>
                <button
                  type="button"
                  onClick={handleCopyReraId}
                  className="inline-flex items-center gap-1 rounded-xs border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink"
                  title="Copy MahaRERA registration number"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3 w-3 text-status-success" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
                <StatusBadge status={project.status} />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-ink-muted">
                  <Clock className="h-3.5 w-3.5 text-brand-strong" aria-hidden="true" />
                  <span>
                    Updated{' '}
                    <strong className="font-mono font-medium text-ink">
                      {formatRelativeSync(project.lastSyncedAt)}
                    </strong>
                  </span>
                </span>
                {!project.isSampleData && (
                  <button
                    type="button"
                    onClick={() => void runLookup(project.reraId, { refresh: true })}
                    disabled={searchLoading}
                    title="Refresh latest filings from MahaRERA"
                    className="inline-flex items-center gap-1 rounded-xs border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink-secondary hover:border-brand-strong hover:text-brand-strong disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${
                        searchLoading && (searchMode === 'refresh' || searchMode === 'auto')
                          ? 'animate-spin'
                          : ''
                      }`}
                      aria-hidden="true"
                    />
                    Refresh
                  </button>
                )}
                <a
                  href={project.officialMahaReraUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-brand-strong hover:text-brand-hover"
                >
                  Official Portal
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* 5-Card KPI Grid */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-sm border border-line bg-surface p-3.5">
                <p className="text-xs text-ink-muted">Timeline status</p>
                <p
                  className={`mt-1.5 font-display text-base font-bold ${
                    !possession.isKnown
                      ? 'text-ink-muted'
                      : possession.isExtended
                        ? 'text-status-warning'
                        : 'text-status-success'
                  }`}
                >
                  {!possession.isKnown
                    ? 'Not reported'
                    : possession.isExtended
                      ? possession.label
                      : 'On Schedule'}
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-muted">
                  {possession.isKnown
                    ? `Orig: ${formatDate(project.originalCompletionDate)}`
                    : 'Not in public summary'}
                </p>
              </div>

              <div className="rounded-sm border border-line bg-surface p-3.5">
                <p className="text-xs text-ink-muted">Revised completion</p>
                <p className="mt-1.5 font-mono text-base font-bold tabular-nums text-ink">
                  {formatDate(project.revisedCompletionDate)}
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-muted">
                  Reg: {formatDate(project.registrationDate)}
                </p>
              </div>

              <div className="rounded-sm border border-line bg-surface p-3.5">
                <p className="text-xs text-ink-muted">Total inventory</p>
                <p className="mt-1.5 font-mono text-base font-bold tabular-nums text-ink">
                  {totalUnitsKnown ? `${formatNumber(project.totalUnits)} Units` : 'Not reported'}
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {totalUnitsKnown
                    ? `${project.totalBuildings} building${project.totalBuildings === 1 ? '' : 's'}`
                    : 'Not in public filing'}
                </p>
              </div>

              <div className="rounded-sm border border-line bg-surface p-3.5">
                <p className="text-xs text-ink-muted">Units sold</p>
                <p className="mt-1.5 font-mono text-base font-bold tabular-nums text-ink">
                  {totalUnitsKnown ? `${soldPct}% (${formatNumber(project.soldUnits)})` : 'Not reported'}
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-muted">
                  {totalUnitsKnown ? `${formatNumber(unsoldUnits)} unsold` : 'Not in public filing'}
                </p>
              </div>

              <div className="rounded-sm border border-line bg-surface p-3.5 sm:col-span-2 lg:col-span-1">
                <p className="text-xs text-ink-muted">Legal &amp; complaints</p>
                <p
                  className={`mt-1.5 font-display text-base font-bold ${
                    escalatedCount > 0 || injunctionCount > 0
                      ? 'text-status-danger'
                      : project.complaints.length > 0 || project.litigations.length > 0
                        ? 'text-status-warning'
                        : 'text-status-success'
                  }`}
                >
                  {project.complaints.length} Complaint{project.complaints.length === 1 ? '' : 's'},{' '}
                  {project.litigations.length} Case{project.litigations.length === 1 ? '' : 's'}
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-muted">
                  {project.documents.length} statutory docs
                </p>
              </div>
            </div>

            {/* 9-Tab Statutory Disclosures */}
            <DisclosureTabs
              key={`${project.reraId}:${initialTab ?? 'overview'}`}
              project={project}
              initialTab={initialTab}
            />

            <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-ink-muted">
              <strong>Source &amp; Disclaimer:</strong> {project.sourceLabel} Statutory property disclosures should always be verified directly on the official{' '}
              <a
                href={project.officialMahaReraUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-brand-strong underline underline-offset-4 hover:text-brand-hover"
              >
                MahaRERA portal
              </a>
              . Propcinity displays factual public-record summaries only and does not provide legal, financial, or tax advice.
            </p>
          </section>
        )}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: ProjectDossier['status'] }) {
  const styles: Record<ProjectDossier['status'], string> = {
    Active: 'bg-status-success-light text-status-success border-status-success/30',
    Completed: 'bg-brand-light text-brand-strong border-brand-strong/25',
    Lapsed: 'bg-status-warning-light text-status-warning border-status-warning/30',
    'Under Abeyance': 'bg-status-danger-light text-status-danger border-status-danger/30',
    Revoked: 'bg-status-danger-light text-status-danger border-status-danger/30',
    'De-Registered': 'bg-paper text-ink-muted border-line',
  }
  return (
    <span className={`inline-flex rounded-xs border px-2 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {status}
    </span>
  )
}
