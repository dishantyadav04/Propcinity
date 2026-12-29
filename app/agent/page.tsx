'use client'

import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Landmark,
  MessageCircle,
  Phone,
  RefreshCw,
} from 'lucide-react'
import { useAgent } from '@/components/agent/AgentContext'
import { AdvisorAvatar, IntentBadge, SlaBadge } from '@/components/admin/leads/shared'
import { formatCompactINR, buildLoanWhatsappUrl } from '@/components/agent/CrmPrimitives'
import { formatPhone, isOverdue } from '@/lib/lead-format'
import { formatIndianMobile } from '@/lib/phone'
import { relativeTime } from '@/lib/lead-sla'
import { buildWhatsappUrl } from '@/lib/lead-templates'
import type { LeadIntent, LeadStatus } from '@/types/admin-lead'

const PROPERTY_FUNNEL = [
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'site_visit_scheduled', label: 'Visit scheduled' },
  { key: 'site_visit_done', label: 'Visit done' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'negotiating', label: 'Negotiating' },
] as const

const LOAN_FUNNEL = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'documents_pending', label: 'Docs pending' },
  { key: 'under_review', label: 'Under review' },
  { key: 'sanctioned', label: 'Sanctioned' },
  { key: 'disbursed', label: 'Disbursed' },
] as const

export default function AgentHubPage() {
  const { agent, summary, loading, error, refresh } = useAgent()

  if (loading) {
    return (
      <div className="max-w-7xl space-y-5" aria-busy="true">
        <div className="shimmer h-10 w-64 rounded-[var(--radius-xs)]" />
        <div className="shimmer h-24 w-full rounded-[var(--radius)]" />
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="shimmer h-72 rounded-[var(--radius)]" />
          <div className="shimmer h-72 rounded-[var(--radius)]" />
        </div>
      </div>
    )
  }

  if (error || !agent) {
    return (
      <p className="text-sm font-semibold text-[var(--danger)]">
        {error || 'Could not load your agent workspace.'}
      </p>
    )
  }

  const prop = summary?.property
  const loan = summary?.loan
  const totalOverdue = prop?.overdue ?? 0
  const totalUncontacted = prop?.uncontacted ?? 0
  const totalDocsPending = loan?.documentsPending ?? 0

  return (
    <div className="max-w-7xl space-y-6">
      {/* Workbench Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            {agent.name}&apos;s Workspace
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            {totalOverdue > 0 || totalUncontacted > 0 || totalDocsPending > 0
              ? `${totalOverdue} overdue follow-up${totalOverdue === 1 ? '' : 's'} · ${totalUncontacted} uncontacted lead${totalUncontacted === 1 ? '' : 's'}${loan ? ` · ${totalDocsPending} loan file${totalDocsPending === 1 ? '' : 's'} awaiting docs` : ''}`
              : 'All follow-ups and queues are caught up.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          {agent.canAccessProperty && (
            <Link
              href="/property"
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              Property CRM
            </Link>
          )}
          {agent.canAccessLoan && (
            <Link
              href="/loan"
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#AD2E00]"
            >
              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
              Loan CRM
            </Link>
          )}
        </div>
      </div>

      {/* Unified CRM Metrics Bar */}
      <div className="grid divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
        {agent.canAccessProperty && (
          <>
            <Link
              href="/property"
              className="block p-4 transition-colors hover:bg-[var(--surface-raised)]/50"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">Active Property Leads</span>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {prop?.active ?? 0}
              </p>
              <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                {prop?.won ?? 0} closed won
              </span>
            </Link>
            <Link
              href="/property?preset=due"
              className="block p-4 transition-colors hover:bg-[var(--surface-raised)]/50"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">Overdue Follow-ups</span>
              <p
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  (prop?.overdue ?? 0) > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {prop?.overdue ?? 0}
              </p>
              <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                {prop?.uncontacted ?? 0} never contacted
              </span>
            </Link>
            <Link
              href="/property?tab=visits"
              className="block p-4 transition-colors hover:bg-[var(--surface-raised)]/50"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">Upcoming Site Visits</span>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {prop?.upcomingVisits ?? 0}
              </p>
              <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                {agent.visibilityScope === 'team_pool'
                  ? `${prop?.unassignedPool ?? 0} in claim pool`
                  : 'Scheduled visits'}
              </span>
            </Link>
          </>
        )}

        {agent.canAccessLoan && (
          <>
            <Link
              href="/loan"
              className="block p-4 transition-colors hover:bg-[var(--surface-raised)]/50"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">Active Loan Pipeline</span>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {formatCompactINR(loan?.pipelineVolume ?? 0)}
              </p>
              <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                {loan?.openApplications ?? 0} open file{(loan?.openApplications ?? 0) === 1 ? '' : 's'}
              </span>
            </Link>
            <Link
              href="/loan?status=documents_pending"
              className="block p-4 transition-colors hover:bg-[var(--surface-raised)]/50"
            >
              <span className="text-xs font-medium text-[var(--text-muted)]">Docs Pending / Callbacks</span>
              <p
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  (loan?.documentsPending ?? 0) > 0
                    ? 'text-[var(--warning)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {loan?.documentsPending ?? 0}{' '}
                <span className="text-base font-semibold text-[var(--text-muted)]">
                  / {loan?.activeCallbacks ?? 0}
                </span>
              </p>
              <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                {loan?.sanctioned ?? 0} sanctioned · {loan?.disbursed ?? 0} disbursed
              </span>
            </Link>
          </>
        )}
      </div>

      {/* Main CRM Grid: Action Queue + Pipeline Funnels */}
      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        {/* Left: Action Required Today */}
        <div className="space-y-5">
          {agent.canAccessProperty && (
            <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Priority Property Leads
                  </h2>
                </div>
                <Link
                  href="/property"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Open full pipeline
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {!prop?.urgentLeads || prop.urgentLeads.length === 0 ? (
                <div className="flex items-center gap-3 px-4 py-8 text-sm text-[var(--text-muted)]">
                  <CheckCircle2 className="h-5 w-5 text-[var(--success)]" aria-hidden="true" />
                  <span>No urgent property leads right now.</span>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {prop.urgentLeads.map((lead) => {
                    const overdue = isOverdue(lead.next_follow_up_at)
                    return (
                      <div
                        key={lead.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-raised)]/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <AdvisorAvatar name={lead.name} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/property?lead=${lead.id}`}
                                className="truncate text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary-strong)]"
                              >
                                {lead.name}
                              </Link>
                              <IntentBadge
                                intent={lead.intent_label as LeadIntent | null}
                                score={lead.intent_score}
                              />
                            </div>
                            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                              <span className="truncate">
                                {lead.project_name ?? 'General consultation'}
                              </span>
                              <span className="text-[var(--border-strong)]">·</span>
                              <span className="font-mono">{formatPhone(lead.phone)}</span>
                              {lead.next_follow_up_at && (
                                <>
                                  <span className="text-[var(--border-strong)]">·</span>
                                  <span
                                    className={
                                      overdue
                                        ? 'font-semibold text-[var(--danger)]'
                                        : 'text-[var(--text-muted)]'
                                    }
                                  >
                                    {overdue ? 'Overdue ' : 'Due '}
                                    {relativeTime(lead.next_follow_up_at)}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <SlaBadge
                            lead={{
                              intent_label: lead.intent_label as LeadIntent | null,
                              created_at: lead.created_at,
                              first_contacted_at: lead.first_contacted_at,
                              status: lead.status as LeadStatus,
                            }}
                          />
                          {lead.phone && (
                            <>
                              <a
                                href={`tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}`}
                                aria-label={`Call ${lead.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                              >
                                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                              <a
                                href={buildWhatsappUrl(
                                  {
                                    name: lead.name,
                                    phone: lead.phone,
                                    projects: lead.project_name ? { name: lead.project_name } : null,
                                    site_visit_at: lead.site_visit_at,
                                  },
                                  'first_contact',
                                  agent.name,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`WhatsApp ${lead.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--success)] hover:border-[var(--success)]/50"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            </>
                          )}
                          <Link
                            href={`/property?lead=${lead.id}`}
                            className="inline-flex h-8 items-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                          >
                            Open
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {agent.canAccessLoan && (
            <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Active Loan Files
                  </h2>
                </div>
                <Link
                  href="/loan"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Open Loan CRM
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {!loan?.urgentApplications || loan.urgentApplications.length === 0 ? (
                <div className="flex items-center gap-3 px-4 py-8 text-sm text-[var(--text-muted)]">
                  <CheckCircle2 className="h-5 w-5 text-[var(--success)]" aria-hidden="true" />
                  <span>No open loan files assigned yet.</span>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {loan.urgentApplications.map((app) => (
                    <div
                      key={app.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-raised)]/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <AdvisorAvatar name={app.applicantName} />
                        <div className="min-w-0">
                          <Link
                            href={`/loan?app=${app.id}`}
                            className="truncate text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary-strong)]"
                          >
                            {app.applicantName}
                          </Link>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {app.bankName}
                            </span>
                            <span className="text-[var(--border-strong)]">·</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {formatCompactINR(app.amount)}
                            </span>
                            <span className="text-[var(--border-strong)]">·</span>
                            <span className="font-mono">{formatIndianMobile(app.applicantPhone)}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1 text-[11px] font-semibold capitalize text-[var(--text-primary)]">
                          {app.status.replace(/_/g, ' ')}
                        </span>
                        <a
                          href={`tel:+91${app.applicantPhone.replace(/\D/g, '').slice(-10)}`}
                          aria-label={`Call ${app.applicantName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <a
                          href={buildLoanWhatsappUrl({
                            phone: app.applicantPhone,
                            applicantName: app.applicantName,
                            bankName: app.bankName,
                            amount: app.amount,
                            advisorName: agent.name,
                            templateId:
                              app.status === 'documents_pending' ? 'doc_checklist' : 'intro_call',
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${app.applicantName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--success)] hover:border-[var(--success)]/50"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <Link
                          href={`/loan?app=${app.id}`}
                          className="inline-flex h-8 items-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                        >
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right: Pipeline Stage Funnels */}
        <div className="space-y-5">
          {agent.canAccessProperty && prop && (
            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Property Pipeline Funnel
                </h2>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {prop.active} active
                </span>
              </div>
              <div className="space-y-2.5">
                {PROPERTY_FUNNEL.map((stage) => {
                  const count = prop.stageCounts?.[stage.key] ?? 0
                  const max = Math.max(1, prop.active)
                  const pct = Math.round((count / max) * 100)
                  return (
                    <Link
                      key={stage.key}
                      href={`/property?status=${stage.key}`}
                      className="group block space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-secondary)] group-hover:text-[var(--primary-strong)]">
                          {stage.label}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {count}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary-strong)] transition-all duration-200"
                          style={{ width: `${count > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {agent.canAccessLoan && loan && (
            <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Loan Pipeline by Stage
                </h2>
                <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {formatCompactINR(loan.pipelineVolume)}
                </span>
              </div>
              <div className="space-y-2.5">
                {LOAN_FUNNEL.map((stage) => {
                  const stat = loan.stageCounts?.[stage.key] ?? { count: 0, volume: 0 }
                  const totalFiles = Math.max(
                    1,
                    loan.openApplications + loan.disbursed,
                  )
                  const pct = Math.round((stat.count / totalFiles) * 100)
                  return (
                    <Link
                      key={stage.key}
                      href={`/loan?status=${stage.key}`}
                      className="group block space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-secondary)] group-hover:text-[var(--primary-strong)]">
                          {stage.label}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          <strong>{stat.count}</strong>
                          {stat.volume > 0 && (
                            <span className="ml-1.5 text-[var(--text-muted)]">
                              ({formatCompactINR(stat.volume)})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                        <div
                          className="h-full rounded-full bg-[var(--surface-dark)] transition-all duration-200 dark:bg-[var(--primary)]"
                          style={{ width: `${stat.count > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {/* Quick CRM Shortcuts Reference */}
          <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              SLA Targets
            </div>
            <dl className="mt-2.5 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Hot lead</dt>
                <dd className="mt-0.5 font-mono font-bold text-[var(--danger)]">2 hrs</dd>
              </div>
              <div className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Warm lead</dt>
                <dd className="mt-0.5 font-mono font-bold text-[var(--text-primary)]">24 hrs</dd>
              </div>
              <div className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Cold lead</dt>
                <dd className="mt-0.5 font-mono font-bold text-[var(--text-secondary)]">72 hrs</dd>
              </div>
            </dl>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Tip: Press <kbd className="rounded border border-[var(--border)] px-1 font-mono">/</kbd> to search or <kbd className="rounded border border-[var(--border)] px-1 font-mono">B</kbd> to switch between List and Kanban Board inside any desk.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
