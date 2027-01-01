'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { History, RefreshCcw, UserRound } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import PageHeader from '@/components/admin/ui/PageHeader'
import FilterBar from '@/components/admin/ui/FilterBar'
import DataTable, { type Column } from '@/components/admin/ui/DataTable'
import EmptyState from '@/components/admin/ui/EmptyState'
import { adminFetch } from '@/lib/admin-fetch'
import { useUrlState } from '@/hooks/useUrlState'
import { useAdvisors } from '@/hooks/useAdvisors'
import {
  auditActionTone,
  auditActionVerb,
  auditEntityHref,
  auditEntityLabel,
} from '@/lib/admin-audit'
import { auditDiff, auditIp, formatAuditValue } from '@/lib/audit'
import { relativeTime } from '@/lib/lead-sla'
import { AUDIT_ENTITY_TYPES, type AdminAuditEntry, type AdminAuditResponse } from '@/types/admin-audit'

type ActivityUrlState = {
  entity: string
  actor: string
  q: string
  page: string
}

const ACTIVITY_URL_DEFAULTS: ActivityUrlState = {
  entity: 'all',
  actor: 'all',
  q: '',
  page: '1',
}

const PAGE_SIZE = 25

const ENTITY_OPTIONS = [
  { value: 'all', label: 'All records' },
  ...AUDIT_ENTITY_TYPES.map((entity) => ({ value: entity, label: auditEntityLabel(entity) })),
]

export default function AdminActivityPage() {
  return (
    <Suspense fallback={<ActivitySkeleton />}>
      <ActivityContent />
    </Suspense>
  )
}

function ActivitySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="shimmer h-10 w-48 rounded-[var(--radius)]" />
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="shimmer h-16 rounded-[var(--radius)]" />
        ))}
      </div>
    </div>
  )
}

function AuditDiffDetails({ meta }: { meta: Record<string, unknown> }) {
  const diff = auditDiff(meta)
  const fields = Object.entries(diff)
  if (fields.length === 0) return null

  return (
    <details className="mt-1.5">
      <summary className="cursor-pointer text-xs font-semibold text-[var(--primary-strong)]">
        {fields.length} changed field{fields.length === 1 ? '' : 's'}
      </summary>
      <div className="mt-2 overflow-x-auto rounded-[var(--radius-xs)] border border-[var(--border)]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--surface-raised)] text-[var(--text-secondary)]">
            <tr>
              <th className="px-2 py-1.5 font-semibold">Field</th>
              <th className="px-2 py-1.5 font-semibold">Before</th>
              <th className="px-2 py-1.5 font-semibold">After</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {fields.map(([field, [before, after]]) => (
              <tr key={field}>
                <td className="whitespace-nowrap px-2 py-1 font-mono font-semibold text-[var(--text-primary)]">{field}</td>
                <td className="max-w-[16rem] break-words px-2 py-1 text-[var(--text-muted)]">{formatAuditValue(before)}</td>
                <td className="max-w-[16rem] break-words px-2 py-1 text-[var(--text-secondary)]">{formatAuditValue(after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

function ActivityContent() {
  const [state, setState] = useUrlState<ActivityUrlState>(ACTIVITY_URL_DEFAULTS)
  const advisors = useAdvisors()
  const [searchDraft, setSearchDraft] = useState(state.q)
  const [prevQueryQ, setPrevQueryQ] = useState(state.q)
  if (prevQueryQ !== state.q) {
    setPrevQueryQ(state.q)
    setSearchDraft(state.q)
  }
  const [entries, setEntries] = useState<AdminAuditEntry[]>([])
  const [total, setTotal] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null)

  const page = Math.max(1, Number(state.page) || 1)
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchDraft.trim()
      if (trimmed !== state.q) setState({ q: trimmed })
    }, 300)
    return () => clearTimeout(timer)
  }, [searchDraft, state.q, setState])

  const query = (() => {
    const params = new URLSearchParams()
    params.set('page', String(page))
    params.set('limit', String(PAGE_SIZE))
    if (state.entity !== 'all') params.set('entity', state.entity)
    if (state.actor !== 'all') params.set('actor', state.actor)
    if (state.q) params.set('q', state.q)
    return params.toString()
  })()

  const requestKey = `${query}|${refreshKey}`
  const loading = loadedKey !== requestKey
  const error = errorState?.key === requestKey ? errorState.message : ''

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    adminFetch(`/api/admin/activity?${query}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null) as (AdminAuditResponse & { error?: string }) | null
        if (!active) return
        if (!res.ok || !data) {
          setErrorState({ key: requestKey, message: data?.error ?? 'Could not load the activity log' })
          setEntries([])
          setTotal(0)
          return
        }
        setErrorState(null)
        setEntries(data.entries ?? [])
        setTotal(data.total ?? 0)
      })
      .catch((err) => {
        if (!active || (err as Error).name === 'AbortError') return
        setErrorState({ key: requestKey, message: 'Could not load the activity log' })
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [query, requestKey])

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), [])

  const actorName = state.actor === 'none'
    ? 'Attributed to Admin'
    : advisors.find((advisor) => advisor.id === state.actor)?.name

  const filters = [
    state.entity !== 'all'
      ? {
          key: 'entity',
          label: `Record: ${auditEntityLabel(state.entity)}`,
          onRemove: () => setState({ entity: 'all' }),
        }
      : null,
    state.actor !== 'all'
      ? {
          key: 'actor',
          label: `Advisor: ${actorName ?? 'Unknown'}`,
          onRemove: () => setState({ actor: 'all' }),
        }
      : null,
  ].filter((filter): filter is NonNullable<typeof filter> => filter !== null)

  const columns: Column<AdminAuditEntry>[] = [
    {
      key: 'when',
      header: 'When',
      className: 'whitespace-nowrap',
      render: (entry) => (
        <div>
          <p className="font-semibold text-[var(--text-primary)]">{relativeTime(entry.created_at)}</p>
          <p className="text-xs text-[var(--text-muted)]">
            {new Date(entry.created_at).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: 'numeric',
              month: 'short',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </p>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Advisor',
      render: (entry) => (
        <div>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
            <UserRound className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            {entry.actor_name}
          </span>
          {auditIp(entry.meta) && (
            <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">{auditIp(entry.meta)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (entry) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={auditActionTone(entry.action)}>{auditActionVerb(entry.action)}</Badge>
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {auditEntityLabel(entry.entity_type)}
          </span>
        </div>
      ),
    },
    {
      key: 'summary',
      header: 'What changed',
      render: (entry) => {
        const href = auditEntityHref(entry.entity_type, entry.entity_id)
        return (
          <div className="min-w-0">
            <p className="truncate font-semibold text-[var(--text-primary)]" title={entry.summary}>
              {entry.summary}
            </p>
            {href ? (
              <Link
                href={href}
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Open lead
              </Link>
            ) : (
              <span className="mt-0.5 block truncate font-mono text-xs text-[var(--text-muted)]">
                {entry.action}
              </span>
            )}
            <AuditDiffDetails meta={entry.meta} />
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Activity"
        description="An append-only record of every admin change, attributed through the Acting as selector."
        breadcrumbs={[{ label: 'Admin', href: '/' }, { label: 'Activity' }]}
        actions={
          <Button variant="secondary" size="sm" onClick={refresh} loading={loading}>
            <RefreshCcw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <FilterBar
        search={searchDraft}
        onSearchChange={setSearchDraft}
        searchPlaceholder="Search summary, action or advisor"
        filters={filters}
        onClear={() => setState({ entity: 'all', actor: 'all', q: '' })}
      >
        <select
          value={state.entity}
          onChange={(event) => setState({ entity: event.target.value })}
          aria-label="Filter by record type"
          className="min-h-11 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          {ENTITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>

        <select
          value={state.actor}
          onChange={(event) => setState({ actor: event.target.value })}
          aria-label="Filter by advisor"
          className="min-h-11 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          <option value="all">All advisors</option>
          <option value="none">Unattributed (Admin)</option>
          {advisors.map((advisor) => (
            <option key={advisor.id} value={advisor.id}>{advisor.name}</option>
          ))}
        </select>
      </FilterBar>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
          <span className="min-w-0 flex-1">
            {error}
            {error.includes('migration') ? ' Apply supabase/migrations/20261104_admin_audit_log.sql.' : ''}
          </span>
          <Button variant="ghost" size="sm" onClick={refresh}>Retry</Button>
        </div>
      )}

      <p className="text-xs font-semibold text-[var(--text-muted)]" aria-live="polite">
        {loading
          ? 'Loading activity…'
          : `${total.toLocaleString('en-IN')} ${total === 1 ? 'entry' : 'entries'}${filters.length > 0 || state.q ? ' matching these filters' : ''}. Newest first.`}
      </p>

      <DataTable
        columns={columns}
        rows={entries}
        getRowId={(entry) => entry.id}
        loading={loading}
        emptyState={
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
            <EmptyState
              icon={History}
              title={filters.length > 0 || state.q ? 'No activity matches these filters' : 'No activity yet'}
              hint={
                filters.length > 0 || state.q
                  ? 'Try a different record type, advisor or search term.'
                  : 'Admin changes to leads, settings, projects and other records will appear here.'
              }
              action={
                filters.length > 0 || state.q ? (
                  <Button size="sm" variant="secondary" onClick={() => setState({ entity: 'all', actor: 'all', q: '' })}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          </div>
        }
        renderCard={(entry) => {
          const href = auditEntityHref(entry.entity_type, entry.entity_id)
          return (
            <div className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={auditActionTone(entry.action)}>{auditActionVerb(entry.action)}</Badge>
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  {relativeTime(entry.created_at)}
                </span>
              </div>
              <p className="font-semibold text-[var(--text-primary)]">{entry.summary}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <UserRound className="h-3 w-3" aria-hidden="true" />
                  {entry.actor_name}
                </span>
                {auditIp(entry.meta) && <span className="font-mono">{auditIp(entry.meta)}</span>}
                <span>{auditEntityLabel(entry.entity_type)}</span>
                <span>{new Date(entry.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
              </div>
              <AuditDiffDetails meta={entry.meta} />
              {href && (
                <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--primary-strong)] hover:underline">
                  Open lead
                </Link>
              )}
            </div>
          )
        }}
      />

      {!loading && entries.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-muted)]">Page {page} of {pages}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setState({ page: String(Math.max(1, page - 1)) })}
              disabled={page <= 1}
              className="min-h-11 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setState({ page: String(Math.min(pages, page + 1)) })}
              disabled={page >= pages}
              className="min-h-11 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
