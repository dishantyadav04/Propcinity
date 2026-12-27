'use client'

import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
  Upload,
} from 'lucide-react'
import type { LoanDocumentItem, LoanDocumentStatus } from './aggregator-types'

export interface LoanDocumentChecklistProps {
  items: LoanDocumentItem[]
  loading?: boolean
  error?: string | null
  uploadsEnabled?: boolean
  onToggleReady?: (itemId: string) => void
  onUploadClick?: (itemId: string) => void
  onRetry?: () => void
}

const STATUS_META: Record<LoanDocumentStatus, { label: string; className: string }> = {
  not_started: {
    label: 'Pending',
    className: 'border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]',
  },
  ready: {
    label: 'Ready',
    className: 'border-[var(--primary-strong)]/40 bg-[var(--primary-light)] text-[var(--primary-strong)]',
  },
  uploaded: {
    label: 'Uploaded',
    className: 'border-[var(--warning)]/40 bg-[var(--warning-light)] text-[var(--warning)]',
  },
  verified: {
    label: 'Verified',
    className: 'border-[var(--success)]/40 bg-[var(--success-light)] text-[var(--success)]',
  },
}

export default function LoanDocumentChecklist({
  items,
  loading = false,
  error = null,
  uploadsEnabled = false,
  onToggleReady,
  onUploadClick,
  onRetry,
}: LoanDocumentChecklistProps) {
  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading document checklist"
        className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="shimmer h-5 w-1/3 rounded" />
        <div className="shimmer h-12 w-full rounded" />
        <div className="shimmer h-12 w-full rounded" />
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
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/40 bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--background)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        )}
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
        <FileText className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">No documents listed</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Select an employment type or open an application to see your tailored document checklist.
        </p>
      </div>
    )
  }

  const completedCount = items.filter((item) => item.status !== 'not_started').length
  const progressPct = Math.round((completedCount / items.length) * 100)
  const categories = Array.from(new Set(items.map((item) => item.category)))

  return (
    <section
      aria-labelledby="loan-docs-checklist-heading"
      className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="loan-docs-checklist-heading"
            className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Document upload checklist
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Track the documents lenders typically request after initial sanction review. Do not enter Aadhaar or PAN numbers on this page.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-center">
          <div className="h-2 w-28 overflow-hidden rounded-full bg-[var(--surface-raised)]">
            <div
              className="h-full w-full origin-left bg-[var(--success)] transition-transform duration-200"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
          <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
            {completedCount}/{items.length} ({progressPct}%)
          </span>
        </div>
      </div>

      {!uploadsEnabled && (
        <div className="flex items-start gap-2.5 rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="max-w-[68ch]">
            Direct file upload is disabled in this phase until private encrypted storage, access rules, and automatic deletion rules are active. Mark each document as ready and share directly with your chosen lender during verification.
          </p>
        </div>
      )}

      <div className="space-y-5">
        {categories.map((category) => (
          <div key={category} className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--text-muted)]">{category}</h3>
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {items
                .filter((item) => item.category === category)
                .map((item) => {
                  const statusMeta = STATUS_META[item.status]
                  const isReady = item.status !== 'not_started'
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isReady}
                          disabled={item.status === 'uploaded' || item.status === 'verified' || !onToggleReady}
                          onChange={() => onToggleReady?.(item.id)}
                          className="mt-0.5 h-5 w-5 shrink-0 rounded border-[var(--border-strong)] accent-[var(--primary-strong)]"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-sm font-semibold ${
                                isReady ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {item.title}
                            </span>
                            {item.required && (
                              <span className="rounded bg-[var(--background)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                                Required
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 max-w-[65ch] text-xs leading-relaxed text-[var(--text-secondary)]">
                            {item.description}
                          </p>
                        </div>
                      </label>

                      <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold ${statusMeta.className}`}
                        >
                          {item.status === 'verified' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          {statusMeta.label}
                        </span>
                        {uploadsEnabled && onUploadClick && (
                          <button
                            type="button"
                            onClick={() => onUploadClick(item.id)}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
                          >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            Upload
                          </button>
                        )}
                      </div>
                    </li>
                  )
                })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
