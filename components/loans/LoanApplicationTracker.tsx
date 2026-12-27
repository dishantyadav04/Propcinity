'use client'

import Link from 'next/link'
import {
  AlertCircle,
  Check,
  Clock,
  FileText,
  Landmark,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { formatINR } from '@/lib/finance-calculations'
import type { LoanApplicationRecord, LoanApplicationStatus } from './aggregator-types'

export interface LoanApplicationTrackerProps {
  applications: LoanApplicationRecord[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  applyHref?: string
}

const TRACKER_STAGES: { key: LoanApplicationStatus; label: string }[] = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'documents_pending', label: 'Documents' },
  { key: 'under_review', label: 'Under review' },
  { key: 'sanctioned', label: 'Sanctioned' },
  { key: 'disbursed', label: 'Disbursed' },
]

const STATUS_BADGE: Record<LoanApplicationStatus, { label: string; className: string }> = {
  submitted: {
    label: 'Submitted',
    className: 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-primary)]',
  },
  documents_pending: {
    label: 'Documents pending',
    className: 'border-[var(--warning)]/40 bg-[var(--warning-light)] text-[var(--warning)]',
  },
  under_review: {
    label: 'Under review',
    className: 'border-[var(--primary-strong)]/40 bg-[var(--primary-light)] text-[var(--primary-strong)]',
  },
  sanctioned: {
    label: 'Sanctioned',
    className: 'border-[var(--success)]/40 bg-[var(--success-light)] text-[var(--success)]',
  },
  disbursed: {
    label: 'Disbursed',
    className: 'border-[var(--success)] bg-[var(--success)] text-white',
  },
  rejected: {
    label: 'Declined',
    className: 'border-[var(--danger)]/40 bg-[var(--danger-light)] text-[var(--danger)]',
  },
  withdrawn: {
    label: 'Withdrawn',
    className: 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)]',
  },
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export default function LoanApplicationTracker({
  applications,
  loading = false,
  error = null,
  onRetry,
  applyHref = '/loans/apply',
}: LoanApplicationTrackerProps) {
  if (loading) {
    return (
      <div role="status" aria-label="Loading applications" className="space-y-4">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="shimmer h-5 w-1/3 rounded" />
            <div className="shimmer h-10 w-full rounded" />
            <div className="shimmer h-16 w-full rounded" />
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-2 text-sm text-[var(--danger)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/40 bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--background)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        )}
      </div>
    )
  }

  if (applications.length === 0) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center">
        <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">No loan applications yet</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Compare lenders by APR and submit a verified application to track every stage here.
        </p>
        <Link
          href={applyHref}
          className="mt-4 inline-flex min-h-10 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
        >
          Check offers &amp; apply
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {applications.map((app) => {
        const badge = STATUS_BADGE[app.status]
        const isTerminalClosed = app.status === 'rejected' || app.status === 'withdrawn'
        const activeStageIdx = TRACKER_STAGES.findIndex((s) => s.key === app.status)

        return (
          <article
            key={app.id}
            className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)]">
                  <Landmark className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">{app.bankName}</h3>
                  <p className="font-mono text-xs text-[var(--text-muted)]">
                    Ref {app.id.slice(0, 8).toUpperCase()} · Applied {formatDateTime(app.createdAt)}
                  </p>
                </div>
              </div>

              <span className={`inline-flex items-center rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold ${badge.className}`}>
                {badge.label}
              </span>
            </div>

            {/* 5-Stage Progress */}
            {isTerminalClosed ? (
              <div className="flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                <XCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                <span>
                  This application is marked as <strong>{badge.label.toLowerCase()}</strong>. See status notes below for details.
                </span>
              </div>
            ) : (
              <ol
                aria-label="Application progress"
                className="grid grid-cols-1 gap-2 sm:grid-cols-5"
              >
                {TRACKER_STAGES.map((stage, idx) => {
                  const isDone = activeStageIdx > idx || app.status === 'disbursed'
                  const isCurrent = activeStageIdx === idx && app.status !== 'disbursed'
                  return (
                    <li
                      key={stage.key}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={`flex items-center gap-2 rounded-[var(--radius-xs)] border px-2.5 py-2 text-xs ${
                        isDone
                          ? 'border-[var(--success)]/40 bg-[var(--success-light)] font-semibold text-[var(--success)]'
                          : isCurrent
                            ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] font-bold text-[var(--primary-strong)]'
                            : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                          isDone
                            ? 'bg-[var(--success)] text-white'
                            : isCurrent
                              ? 'bg-[var(--primary-strong)] text-white'
                              : 'bg-[var(--surface)] text-[var(--text-muted)]'
                        }`}
                      >
                        {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
                      </span>
                      <span className="truncate">{stage.label}</span>
                    </li>
                  )
                })}
              </ol>
            )}

            {/* Snapshot summary */}
            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Loan amount</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                  {formatINR(app.amount)}
                </dd>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Indicative APR / Rate</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--primary-strong)]">
                  {app.aprPct.toFixed(2)}% <span className="text-xs font-normal text-[var(--text-muted)]">({app.ratePct.toFixed(2)}%)</span>
                </dd>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Est. EMI ({app.tenureYears}y)</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                  {formatINR(Math.round(app.emi))}/mo
                </dd>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Processing fee</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                  {formatINR(app.processingFee)}
                </dd>
              </div>
            </dl>

            {/* Activity timeline */}
            {app.events.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-bold text-[var(--text-primary)]">Status updates</p>
                <ol className="space-y-1.5">
                  {app.events.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex flex-col gap-0.5 rounded-[var(--radius-xs)] bg-[var(--background)] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                        <span className="font-semibold text-[var(--text-primary)]">
                          {STATUS_BADGE[ev.status]?.label ?? ev.status}
                        </span>
                        {ev.note && <span className="text-[var(--text-secondary)]">— {ev.note}</span>}
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="font-mono text-[11px] text-[var(--text-muted)]">
              Rate as of {app.rateAsOf} · Consent v{app.consentVersion} recorded {formatDateTime(app.consentAt)}
            </p>
          </article>
        )
      })}
    </div>
  )
}
