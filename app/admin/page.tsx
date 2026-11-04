'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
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

const TONE: Record<Tone, { icon: string; surface: string }> = {
  primary: { icon: 'text-[var(--primary-strong)]', surface: 'bg-[var(--primary-light)]' },
  danger: { icon: 'text-[var(--danger)]', surface: 'bg-[var(--danger-light)]' },
  warning: { icon: 'text-[var(--warning)]', surface: 'bg-[var(--warning-light)]' },
  success: { icon: 'text-[var(--success)]', surface: 'bg-[var(--success-light)]' },
  neutral: { icon: 'text-[var(--text-muted)]', surface: 'bg-[var(--surface-raised)]' },
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await adminFetch('/api/admin/dashboard-stats')
      const data = await res.json().catch(() => null) as (DashboardStats & { error?: string }) | null
      if (!res.ok || !data) {
        setError(data?.error ?? 'Could not load the dashboard')
        return
      }
      setStats(data)
    } catch {
      setError('Could not load the dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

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
        description={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void load()} loading={loading} aria-label="Refresh dashboard">
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <Link
              href="/admin/projects/new"
              className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius)] bg-[var(--primary-strong)] px-3 text-sm font-bold text-white shadow-[var(--shadow-sm)] hover:opacity-90"
            >
              New project
            </Link>
            <Link
              href="/admin/leads"
              className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius)] border border-[var(--border-strong)] px-3 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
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
            <h2 id="attention-heading" className="text-sm font-black uppercase tracking-widest text-[var(--text-muted)]">
              Needs attention
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">Work these first. Every card opens the matching lead view.</p>
          </div>
          {stats && stats.unreadContact > 0 && (
            <Link href="/admin/contact" className="text-xs font-bold text-[var(--primary)] hover:underline">
              {stats.unreadContact} unread {stats.unreadContact === 1 ? 'message' : 'messages'}
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <AttentionCard
            href="/admin/leads?view=today&followUp=due"
            icon={CalendarCheck}
            label="Follow-ups due"
            value={leads ? leads.overdue + leads.dueToday : null}
            hint={leads ? `${leads.overdue} overdue` : 'Loading'}
            tone="danger"
          />
          <AttentionCard
            href="/admin/leads?view=hot&intent=hot&uncontacted=1"
            icon={Flame}
            label="Hot, never contacted"
            value={leads?.hotUncontacted ?? null}
            hint="First contact SLA"
            tone="warning"
          />
          <AttentionCard
            href="/admin/leads?view=unassigned&assigned=unassigned"
            icon={UserRound}
            label="Unassigned"
            value={leads?.unassigned ?? null}
            hint="Needs an advisor"
            tone="primary"
          />
          <AttentionCard
            href="/admin/leads?view=site_visits&status=site_visit_scheduled&sort=follow_up"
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
          <KpiCard href="/admin/leads?view=all&scope=all" icon={MessageSquare} label="Total leads" value={leads?.total ?? null} tone="primary" />
          <KpiCard href="/admin/leads?view=all&scope=all" icon={UserRound} label="New in 7 days" value={leads?.new7d ?? null} tone="neutral" />
          <KpiCard href="/admin/leads?view=closed&scope=closed" icon={Trophy} label="Won" value={leads?.won ?? null} tone="success" />
          <KpiCard href="/admin/leads?view=closed&scope=closed" icon={XCircle} label="Lost" value={leads?.lost ?? null} tone="danger" />
          <KpiCard href="/admin/projects" icon={Building2} label="Projects" value={stats?.projects ?? null} tone="neutral" />
          <KpiCard href="/admin/builders" icon={HardHat} label="Builders" value={stats?.builders ?? null} tone="neutral" />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="pipeline-heading" className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="pipeline-heading" className="text-sm font-black text-[var(--text-primary)]">Active pipeline</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{activeCount} open leads across six stages</p>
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
                    href={`/admin/leads?view=custom&status=${stage.value}`}
                    className="group grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 rounded-[var(--radius-xs)] py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
                  >
                    <span className="truncate text-xs font-bold text-[var(--text-secondary)] group-hover:text-[var(--primary)]">
                      {humanizeStatus(stage.value)}
                    </span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-raised)]">
                      <span
                        className="block h-full rounded-full bg-[var(--primary)] transition-[width]"
                        style={{ width: `${width}%` }}
                      />
                    </span>
                    <span className="text-right text-xs font-black tabular-nums text-[var(--text-primary)]">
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
            <Link href="/admin/leads?view=all&scope=all" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline">
              View all leads
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section aria-labelledby="intent-heading" className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 id="intent-heading" className="text-sm font-black text-[var(--text-primary)]">Lead intent</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Share of all {total} leads</p>
          <ul className="mt-4 space-y-3">
            {([
              { key: 'hot' as const, icon: Flame, tone: 'danger' as const },
              { key: 'warm' as const, icon: Users, tone: 'warning' as const },
              { key: 'cold' as const, icon: Inbox, tone: 'primary' as const },
            ]).map((item) => {
              const count = leads?.[item.key] ?? 0
              const percent = total > 0 ? Math.round((count / total) * 100) : 0
              const Icon = item.icon
              return (
                <li key={item.key} className="flex items-center gap-3">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full ${TONE[item.tone].surface} ${TONE[item.tone].icon}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <StatusBadge kind="intent" value={item.key} />
                      <span className="font-black tabular-nums text-[var(--text-primary)]">{count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-raised)]">
                      <span className="block h-full rounded-full bg-[var(--primary)]" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-3 py-2 text-xs text-[var(--text-muted)]">
            Hot leads should get a first call within 2 hours.
          </p>
        </section>
      </div>

      <section aria-labelledby="recent-heading" className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <h2 id="recent-heading" className="text-sm font-black text-[var(--text-primary)]">Recent leads</h2>
          <Link href="/admin/leads?view=all&scope=all" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline">
            View all
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading && !stats ? (
          <div className="divide-y divide-[var(--border)]">
            {[1, 2, 3].map((index) => (
              <div key={index} className="flex items-center gap-3 px-5 py-4">
                <div className="h-9 w-9 animate-pulse rounded-full bg-[var(--surface-raised)]" />
                <div className="h-4 w-40 animate-pulse rounded bg-[var(--surface-raised)]" />
                <div className="ml-auto h-4 w-20 animate-pulse rounded bg-[var(--surface-raised)]" />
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
                  href={`/admin/leads?view=all&scope=all&lead=${lead.id}`}
                  className="flex items-center gap-3 px-5 py-3.5 hover:bg-[var(--surface-raised)]/60"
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
                    <span className="text-[10px] text-[var(--text-muted)]">{formatDate(lead.created_at)}</span>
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
      className="group flex flex-col gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 transition-shadow hover:shadow-[var(--shadow-md)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`flex h-9 w-9 items-center justify-center rounded-full ${TONE[tone].surface} ${TONE[tone].icon}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] transition-colors group-hover:text-[var(--primary)]" aria-hidden="true" />
      </div>
      <p className="text-2xl font-black tabular-nums text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
        {value ?? '—'}
      </p>
      <div>
        <p className="text-xs font-bold text-[var(--text-primary)]">{label}</p>
        <p className="text-[10px] text-[var(--text-muted)]">{hint}</p>
      </div>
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
      className="group rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 transition-shadow hover:shadow-[var(--shadow-md)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
    >
      <div className={`flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] ${TONE[tone].surface} ${TONE[tone].icon}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="mt-2 text-xl font-black tabular-nums text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
        {value ?? '—'}
      </p>
      <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]">
        {label}
      </p>
    </Link>
  )
}
