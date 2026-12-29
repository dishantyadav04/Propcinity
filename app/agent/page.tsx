'use client'

import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Clock,
  FileWarning,
  Landmark,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react'
import PageLoader from '@/components/ui/PageLoader'
import { useAgent } from '@/components/agent/AgentContext'

export default function AgentHubPage() {
  const { agent, summary, loading, error } = useAgent()

  if (loading) return <PageLoader />
  if (error || !agent) {
    return (
      <p className="text-sm font-semibold text-[var(--danger)]">
        {error || 'Could not load your agent workspace.'}
      </p>
    )
  }

  return (
    <div className="max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Propcinity Agent Workspace
          </p>
          <h1
            className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Welcome back, {agent.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Access your assigned queues, log buyer calls, and keep follow-ups on schedule.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 self-start rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--success)] sm:self-auto">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          2FA Verified Session
        </div>
      </div>

      {/* Workspace Launch Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {agent.canAccessLoan && (
          <Link
            href="/loan"
            className="group flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 transition-colors duration-150 hover:border-[var(--primary-strong)]"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--primary-light)] text-[var(--primary-strong)]">
                  <Landmark className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--text-secondary)]">
                  /loan
                </span>
              </div>

              <div>
                <h2
                  className="text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--primary-strong)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Loan Desk
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Track home loan applications, collect documents, handle loan callbacks, and quote live bank rates.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4">
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Open apps</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {summary?.loan?.openApplications ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Docs pending</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--warning)]">
                    {summary?.loan?.documentsPending ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Callbacks</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {summary?.loan?.activeCallbacks ?? 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs font-semibold text-[var(--primary-strong)]">
              <span>
                {agent.visibilityScope === 'team_pool' &&
                ((summary?.loan?.unassignedApplications ?? 0) +
                  (summary?.loan?.unassignedCallbacks ?? 0)) > 0
                  ? `${(summary?.loan?.unassignedApplications ?? 0) + (summary?.loan?.unassignedCallbacks ?? 0)} unassigned in pool`
                  : 'Open Loan Desk'}
              </span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>
        )}

        {agent.canAccessProperty && (
          <Link
            href="/property"
            className="group flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 transition-colors duration-150 hover:border-[var(--primary-strong)]"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--surface-raised)] text-[var(--text-primary)]">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--text-secondary)]">
                  /property
                </span>
              </div>

              <div>
                <h2
                  className="text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--primary-strong)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Property Desk
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Work assigned buyer leads, schedule site visits, share RERA-verified projects, and refer loan inquiries.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-4">
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Active leads</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {summary?.property?.active ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Overdue</p>
                  <p
                    className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                      (summary?.property?.overdue ?? 0) > 0
                        ? 'text-[var(--danger)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {summary?.property?.overdue ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Site visits</p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {summary?.property?.upcomingVisits ?? 0}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs font-semibold text-[var(--primary-strong)]">
              <span>
                {agent.visibilityScope === 'team_pool' &&
                (summary?.property?.unassignedPool ?? 0) > 0
                  ? `${summary?.property?.unassignedPool} unassigned in pool`
                  : 'Open Property Desk'}
              </span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </Link>
        )}
      </div>

      {/* Attention Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {agent.canAccessProperty && (
          <>
            <div className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <PhoneCall className="h-5 w-5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
              <div>
                <p className="text-xs text-[var(--text-muted)]">Uncontacted property leads</p>
                <p className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {summary?.property?.uncontacted ?? 0}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <CalendarClock className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
              <div>
                <p className="text-xs text-[var(--text-muted)]">Upcoming site visits</p>
                <p className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {summary?.property?.upcomingVisits ?? 0}
                </p>
              </div>
            </div>
          </>
        )}
        {agent.canAccessLoan && (
          <>
            <div className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <FileWarning className="h-5 w-5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
              <div>
                <p className="text-xs text-[var(--text-muted)]">Loans awaiting docs</p>
                <p className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {summary?.loan?.documentsPending ?? 0}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <Clock className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <div>
                <p className="text-xs text-[var(--text-muted)]">Sanctioned loans</p>
                <p className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                  {summary?.loan?.sanctioned ?? 0}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
