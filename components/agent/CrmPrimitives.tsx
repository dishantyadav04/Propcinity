'use client'

import { useEffect } from 'react'
import { Check, X } from 'lucide-react'
import { whatsappUrl } from '@/lib/lead-templates'
import { formatINR } from '@/lib/finance-calculations'
import { toLocalInput } from '@/lib/lead-format'

/**
 * Full-height right-aligned CRM record slide-over. Escapes table/panel
 * overflow containers cleanly and supports Escape key dismissal.
 */
export function CrmSlideOver({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  children,
}: {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  subtitle?: React.ReactNode
  headerActions?: React.ReactNode
  children: React.ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close record drawer"
        onClick={onClose}
        className="fixed inset-0 bg-black/45 transition-opacity"
      />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex h-dvh w-full max-w-2xl flex-col border-l border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-raised)]/40 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {title}
            </div>
            {subtitle && (
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
      </aside>
    </div>
  )
}

/**
 * Interactive CRM Stage Path (Salesforce/HubSpot style). Completed stages show
 * a subtle check, current stage is emphasized, and clicking any stage advances it.
 */
export function StageStepper<T extends string>({
  stages,
  current,
  disabled,
  onSelect,
}: {
  stages: ReadonlyArray<{ value: T; label: string }>
  current: T
  disabled?: boolean
  onSelect: (next: T) => void
}) {
  const currentIdx = stages.findIndex((s) => s.value === current)

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1" role="group" aria-label="Pipeline stage">
      {stages.map((stage, idx) => {
        const isCurrent = stage.value === current
        const isPast = currentIdx >= 0 && idx < currentIdx
        return (
          <button
            key={stage.value}
            type="button"
            disabled={disabled || isCurrent}
            onClick={() => onSelect(stage.value)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
              isCurrent
                ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
                : isPast
                  ? 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)] hover:border-[var(--success)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            } disabled:cursor-default`}
          >
            {isPast && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
            <span>{stage.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * 1-click follow-up preset chips so agents never have to manually pick
 * calendar timestamps on every call.
 */
export function FollowUpPresets({
  onPick,
}: {
  onPick: (localInputValue: string) => void
}) {
  const makePreset = (hoursFromNow: number, setHour11 = false) => {
    const d = new Date(Date.now() + hoursFromNow * 3_600_000)
    if (setHour11) {
      d.setHours(11, 0, 0, 0)
    }
    return toLocalInput(d.toISOString())
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {[
        { label: 'In 2 hrs', compute: () => makePreset(2) },
        { label: 'Tomorrow 11 AM', compute: () => makePreset(24, true) },
        { label: '+3 days', compute: () => makePreset(72, true) },
        { label: 'Next week', compute: () => makePreset(168, true) },
      ].map((p) => (
        <button
          key={p.label}
          type="button"
          onClick={() => onPick(p.compute())}
          className="rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Shimmer skeleton rows for CRM tables (Operate craft floor: skeletons over spinners).
 */
export function CrmTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[var(--border)]" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="shimmer h-8 w-8 rounded-[var(--radius-xs)]" />
            <div className="space-y-1.5">
              <div className="shimmer h-3.5 w-36 rounded" />
              <div className="shimmer h-3 w-24 rounded" />
            </div>
          </div>
          <div className="hidden space-y-1.5 sm:block">
            <div className="shimmer h-3.5 w-32 rounded" />
            <div className="shimmer h-3 w-20 rounded" />
          </div>
          <div className="shimmer h-6 w-20 rounded-[var(--radius-xs)]" />
          <div className="shimmer h-8 w-16 rounded-[var(--radius-xs)]" />
        </div>
      ))}
    </div>
  )
}

export type LoanWhatsappTemplateId = 'doc_checklist' | 'bank_login' | 'sanction_update' | 'intro_call'

export const LOAN_WHATSAPP_TEMPLATES: Array<{
  id: LoanWhatsappTemplateId
  label: string
}> = [
  { id: 'intro_call', label: 'Loan intro & eligibility' },
  { id: 'doc_checklist', label: 'Document checklist request' },
  { id: 'bank_login', label: 'File logged in with bank' },
  { id: 'sanction_update', label: 'Sanction status update' },
]

export function buildLoanWhatsappUrl(params: {
  phone: string
  applicantName: string
  bankName: string
  amount: number
  advisorName: string
  templateId: LoanWhatsappTemplateId
  missingDocs?: string[]
}): string {
  const amt = formatINR(params.amount)
  const name = params.applicantName || 'there'
  const advisor = params.advisorName || 'Propcinity Loan Desk'
  const bank = params.bankName || 'our partner lender'

  let text = ''
  if (params.templateId === 'doc_checklist') {
    const docsList =
      params.missingDocs && params.missingDocs.length > 0
        ? params.missingDocs.map((d) => `- ${d}`).join('\n')
        : '- PAN & Aadhaar (KYC)\n- Last 3 months salary slips / 2 yrs ITR\n- Last 6 months bank statement\n- Form 16 / Business proof\n- Property cost sheet / Agreement copy'
    text = `Hi ${name}, this is ${advisor} from Propcinity Home Loans regarding your ${amt} loan application with ${bank}. Please share the following pending documents so we can move your file to credit review:\n${docsList}`
  } else if (params.templateId === 'bank_login') {
    text = `Hi ${name}, update from ${advisor} (Propcinity): your ${amt} home loan file with ${bank} has been submitted for credit review. I will keep you posted as soon as verification finishes.`
  } else if (params.templateId === 'sanction_update') {
    text = `Hi ${name}, great news on your ${bank} home loan (${amt})! Please let me know a good time to walk you through the sanction terms and next steps for disbursement. — ${advisor}, Propcinity`
  } else {
    text = `Hi ${name}, this is ${advisor} from Propcinity Home Loans. I am handling your ${amt} home loan inquiry for ${bank}. When is a good time for a quick 5-minute call to verify rates and documents?`
  }

  return whatsappUrl(params.phone, text)
}

export function formatCompactINR(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Rs 0'
  if (amount >= 10_000_000) {
    return `Rs ${(amount / 10_000_000).toFixed(2)} Cr`
  }
  if (amount >= 100_000) {
    return `Rs ${(amount / 100_000).toFixed(1)} L`
  }
  return formatINR(amount)
}
