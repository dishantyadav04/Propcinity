'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  Building2,
  CalendarCheck,
  Flame,
  HardHat,
  Inbox,
  MessageSquare,
  RefreshCcw,
  TriangleAlert,
  Trophy,
  UserRound,
  Users,
  XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/admin/ui/EmptyState'
import PageHeader from '@/components/admin/ui/PageHeader'
import StatusBadge from '@/components/admin/ui/StatusBadge'
import { adminFetch } from '@/lib/admin-fetch'
import { BOARD_STATUSES, formatDate, humanizeStatus } from '@/lib/lead-format'
import type { DashboardStats } from '@/types/dashboard'

type Tone = 'primary' | 'danger' | 'warning' | 'success' | 'neutral'

const TONE: Record<Tone, { icon: string; border: string }> = {
  primary: { icon: 'text-[var(--primary-strong)]', border: 'border-l-[var(--primary)]' },
  danger: { icon: 'text-[var(--danger)]', border: 'border-l-[var(--danger)]' },
  warning: { icon: 'text-[var(--warning)]', border: 'border-l-[var(--warning)]' },
  success: { icon: 'text-[var(--success)]', border: 'border-l-[var(--success)]' },
  neutral: { icon: 'text-[var(--text-muted)]', border: 'border-l-[var(--border-strong)]' },
}

const noopSubscribe = () => () => {}

function getTodayLabel() {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadedKey, setLoadedKey] = useState(-1)
  const [errorState, setErrorState] = useState<{ key: number; message: string } | null>(null)
  const todayLabel = useSyncExternalStore(noopSubscribe, getTodayLabel, () => '')

  const loading = loadedKey !== refreshKey
  const error = errorState?.key === refreshKey ? errorState.message : ''

  const load = useCallback(() => {
    setRefreshKey((value) => value + 1)
  }, [])

  useEffect(() => {
    let active = true
    adminFetch('/api/admin/dashboard-stats')
      .then(async (res) => {
        const data = await res.json().catch(() => null) as (DashboardStats & { error?: string }) | null
        if (!active) return
        if (!res.ok || !data) {
          setErrorState({ key: refreshKey, message: data?.error ?? 'Could not load the dashboard' })
          return
        }
        setErrorState(null)
        setStats(data)
      })
      .catch(() => {
        if (active) setErrorState({ key: refreshKey, message: 'Could not load the dashboard' })
      })
      .finally(() => {
        if (active) setLoadedKey(refreshKey)
      })
    return () => { active = false }
  }, [refreshKey])

  const leads = stats?.leads
  const activeCount = leads
    ? Object.values(leads.pipeline).reduce((sum, count) => sum + count, 0)
    : 0
  const maxPipeline = leads ? Math.max(1, ...Object.values(leads.pipeline)) : 1
  const conversion = leads && leads.won + leads.lost > 0
    ? Math.round((leads.won / (leads.won + leads.lost)) * 100)
    : null
  const total = leads?.total ?? 0

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overview"
        description={todayLabel || undefined}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void load()} loading={loading} aria-label="Refresh dashboard">
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Link
              href="/projects/new"
              className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]"
            >
              New project
            </Link>
            <Link
              href="/leads"
              className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
            >
              Open leads
            </Link>
          </>
        }
      />

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
          <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          {error}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => void load()}>Retry</Button>
        </div>
      )}

      <section aria-labelledby="attention-heading" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 id="attention-heading" className="text-sm font-bold text-[var(--text-primary)]">
              Needs attention
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">Work these first. Every card opens the matching lead view.</p>
          </div>
          {stats && stats.unreadContact > 0 && (
            <Link href="/contact" className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
              {stats.unreadContact} unread {stats.unreadContact === 1 ? 'message' : 'messages'}
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <AttentionCard
            href="/leads?view=today&followUp=due"
            icon={CalendarCheck}
            label="Follow-ups due"
            value={leads ? leads.overdue + leads.dueToday : null}
            hint={leads ? `${leads.overdue} overdue` : 'Loading'}
            tone="danger"
          />
          <AttentionCard
            href="/leads?view=hot&intent=hot&uncontacted=1"
            icon={Flame}
            label="Hot, never contacted"
            value={leads?.hotUncontacted ?? null}
            hint="First contact SLA"
            tone="warning"
          />
          <AttentionCard
            href="/leads?view=unassigned&assigned=unassigned"
            icon={UserRound}
            label="Unassigned"
            value={leads?.unassigned ?? null}
            hint="Needs an advisor"
            tone="primary"
          />
          <AttentionCard
            href="/leads?view=site_visits&status=site_visit_scheduled&sort=follow_up"
            icon={Building2}
            label="Site visits"
            value={leads?.siteVisitsThisWeek ?? null}
            hint="Next 7 days"
            tone="success"
          />
        </div>
      </section>

      <section aria-labelledby="kpi-heading" className="space-y-3">
        <h2 id="kpi-heading" className="sr-only">Key numbers</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <KpiCard href="/leads?view=all&scope=all" icon={MessageSquare} label="Total leads" value={leads?.total ?? null} tone="primary" />
          <KpiCard href="/leads?view=all&scope=all" icon={UserRound} label="New in 7 days" value={leads?.new7d ?? null} tone="neutral" />
          <KpiCard href="/leads?view=closed&scope=closed" icon={Trophy} label="Won" value={leads?.won ?? null} tone="success" />
          <KpiCard href="/leads?view=closed&scope=closed" icon={XCircle} label="Lost" value={leads?.lost ?? null} tone="danger" />
          <KpiCard href="/projects" icon={Building2} label="Projects" value={stats?.projects ?? null} tone="neutral" />
          <KpiCard href="/builders" icon={HardHat} label="Builders" value={stats?.builders ?? null} tone="neutral" />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="pipeline-heading" className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="pipeline-heading" className="text-sm font-bold text-[var(--text-primary)]">Active pipeline</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                <span className="font-mono font-semibold text-[var(--text-primary)]">{activeCount}</span> open leads across six stages
              </p>
            </div>
            {conversion !== null && (
              <Badge tone="success">{conversion}% win rate</Badge>
            )}
          </div>

          <ul className="mt-4 space-y-3">
            {BOARD_STATUSES.map((stage) => {
              const count = leads?.pipeline[stage.value] ?? 0
              const width = leads ? Math.round((count / maxPipeline) * 100) : 0
              return (
                <li key={stage.value}>
                  <Link
                    href={`/leads?view=custom&status=${stage.value}`}
                    className="group grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 rounded-[var(--radius-xs)] py-0.5"
                  >
                    <span className="truncate text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-150 group-hover:text-[var(--primary-strong)]">
                      {humanizeStatus(stage.value)}
                    </span>
                    <span className="h-2 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--surface-raised)]">
                      <span
                        className="block h-full rounded-[var(--radius-xs)] bg-[var(--primary)]"
                        style={{ width: `${width}%` }}
                      />
                    </span>
                    <span className="text-right font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
                      {loading && !leads ? '-' : count}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
            <p className="text-xs text-[var(--text-muted)]">
              {leads ? `${leads.uncontacted} leads have never been contacted.` : 'Loading lead counts.'}
            </p>
            <Link href="/leads?view=all&scope=all" className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
              View all leads
            </Link>
          </div>
        </section>

        <section aria-labelledby="intent-heading" className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 id="intent-heading" className="text-sm font-bold text-[var(--text-primary)]">Lead intent</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Share of all <span className="font-mono font-semibold text-[var(--text-primary)]">{total}</span> leads
          </p>
          <ul className="mt-4 space-y-3.5">
            {([
              { key: 'hot' as const, icon: Flame, tone: 'danger' as const },
              { key: 'warm' as const, icon: Users, tone: 'warning' as const },
              { key: 'cold' as const, icon: Inbox, tone: 'primary' as const },
            ]).map((item) => {
              const count = leads?.[item.key] ?? 0
              const percent = total > 0 ? Math.round((count / total) * 100) : 0
              const Icon = item.icon
              return (
                <li key={item.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${TONE[item.tone].icon}`} aria-hidden="true" />
                      <StatusBadge kind="intent" value={item.key} />
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                      {count} <span className="font-normal text-[var(--text-muted)]">({percent}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--surface-raised)]">
                    <span className="block h-full rounded-[var(--radius-xs)] bg-[var(--surface-dark)]" style={{ width: `${percent}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/60 px-3 py-2 text-xs text-[var(--text-secondary)]">
            Hot leads should get a first call within 2 hours.
          </p>
        </section>
      </div>

      <section aria-labelledby="recent-heading" className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-raised)]/40 px-5 py-3.5">
          <h2 id="recent-heading" className="text-sm font-bold text-[var(--text-primary)]">Recent leads</h2>
          <Link href="/leads?view=all&scope=all" className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
            View all
          </Link>
        </div>

        {loading && !stats ? (
          <div className="divide-y divide-[var(--border)]">
            {[1, 2, 3].map((index) => (
              <div key={index} className="flex items-center gap-3 px-5 py-4">
                <div className="shimmer h-9 w-9 rounded-[var(--radius-xs)]" />
                <div className="shimmer h-4 w-40 rounded" />
                <div className="shimmer ml-auto h-4 w-20 rounded" />
              </div>
            ))}
          </div>
        ) : stats && stats.recentLeads.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No leads yet"
            hint="New enquiries will appear here as soon as they arrive."
          />
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {stats?.recentLeads.map((lead) => (
              <li key={lead.id}>
                <Link
                  href={`/leads?view=all&scope=all&lead=${lead.id}`}
                  className="flex items-center gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-[var(--surface-raised)]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">{lead.name}</p>
                      <StatusBadge kind="intent" value={lead.intent_label} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {lead.projects?.name ?? 'Project not chosen'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge kind="lead" value={lead.status} />
                    <span className="font-mono text-xs text-[var(--text-muted)]">{formatDate(lead.created_at)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function AttentionCard({
  href,
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  href: string
  icon: LucideIcon
  label: string
  value: number | null
  hint: string
  tone: Tone
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col gap-2 rounded-[var(--radius)] border border-[var(--border)] border-l-[3px] ${TONE[tone].border} bg-[var(--surface)] p-4 transition-colors duration-150 hover:border-[var(--border-strong)]`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
          <Icon className={`h-4 w-4 ${TONE[tone].icon}`} aria-hidden="true" />
          {label}
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] transition-colors duration-150 group-hover:text-[var(--primary-strong)]" aria-hidden="true" />
      </div>
      <p className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
        {value ?? '-'}
      </p>
      <p className="text-xs text-[var(--text-muted)]">{hint}</p>
    </Link>
  )
}

function KpiCard({
  href,
  icon: Icon,
  label,
  value,
  tone,
}: {
  href: string
  icon: LucideIcon
  label: string
  value: number | null
  tone: Tone
}) {
  return (
    <Link
      href={href}
      className="group rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors duration-150 hover:border-[var(--border-strong)]"
    >
      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]">
        <Icon className={`h-3.5 w-3.5 ${TONE[tone].icon}`} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
        {value ?? '-'}
      </p>
    </Link>
  )
}
