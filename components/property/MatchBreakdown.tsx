import Link from 'next/link'
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  evaluateProjectFit,
  type FitCheckItem,
  type FitCheckStatus,
  type ProjectFitSummary,
} from '@/lib/fit-checks'
import type { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import type { StoredFinance } from '@/lib/finance-profile'

const STATUS_STYLE: Record<
  FitCheckStatus,
  { Icon: typeof CheckCircle2; label: string; className: string }
> = {
  fits: {
    Icon: CheckCircle2,
    label: 'Fits',
    className: 'text-[var(--success)]',
  },
  does_not_fit: {
    Icon: XCircle,
    label: 'Does not fit',
    className: 'text-[var(--danger)]',
  },
  unknown: {
    Icon: HelpCircle,
    label: 'Not known',
    className: 'text-[var(--text-muted)]',
  },
}

function FitCheckRow({ item }: { item: FitCheckItem }) {
  const { Icon, label, className } = STATUS_STYLE[item.status]
  return (
    <li className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</p>
        <p className="mt-0.5 text-sm leading-snug text-[var(--text-secondary)]">{item.text}</p>
      </div>
      <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold', className)}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    </li>
  )
}

interface MatchBreakdownProps {
  project?: Project
  intent?: UserIntent | null
  finance?: StoredFinance | null
  fitSummary?: ProjectFitSummary | null
}

/**
 * Plain-English fit check breakdown used by the card popover, mobile sheet,
 * and project detail page. Shows factual checks from the buyer's brief plus
 * RERA and litigation warnings — never percentages, score bars, or tier labels.
 */
export default function MatchBreakdown({
  project,
  intent,
  finance,
  fitSummary,
}: MatchBreakdownProps) {
  const summary = fitSummary ?? (project ? evaluateProjectFit(project, intent, { finance }) : null)

  if (!summary) {
    return (
      <div className="space-y-3 text-sm text-[var(--text-secondary)]">
        <p>Set your buyer brief to see how this project checks against your preferences.</p>
        <Link
          href="/brief"
          className="inline-flex min-h-11 items-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
        >
          Set your brief
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Litigation and RERA warnings — always visible */}
      {summary.warnings.length > 0 && (
        <div className="space-y-2">
          {summary.warnings.map((warning) => {
            const isCritical = warning.severity === 'critical'
            const WarnIcon = isCritical ? ShieldAlert : AlertTriangle
            return (
              <div
                key={warning.code}
                role="alert"
                className={cn(
                  'flex items-start gap-2.5 rounded-[var(--radius-xs)] border p-3 text-xs',
                  isCritical
                    ? 'border-[var(--danger)]/35 bg-[var(--danger-light)]/75 text-[var(--danger)]'
                    : 'border-[var(--warning)]/35 bg-[var(--warning-light)]/75 text-[var(--warning)]',
                )}
              >
                <WarnIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-bold text-[var(--text-primary)]">{warning.label}</p>
                  <p className="leading-snug text-[var(--text-secondary)]">{warning.detail}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Brief fit checks */}
      {summary.hasBrief ? (
        <ul className="divide-y divide-[var(--border)]">
          {summary.checks.map((item) => (
            <FitCheckRow key={item.key} item={item} />
          ))}
        </ul>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            Set your brief to check budget, preferred area, BHK availability, and possession date against this project.
          </p>
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2.5">
            {summary.checks.map((item) => (
              <FitCheckRow key={item.key} item={item} />
            ))}
          </ul>
          <Link
            href="/brief"
            className="inline-flex min-h-11 items-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
          >
            Set your brief to check fit
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
        <span>Checks compare project records against your saved brief{summary.hasFinance ? ' and finance details' : ''}.</span>
        <div className="flex items-center gap-3">
          {!summary.hasFinance && (
            <Link href="/profile/preferences#finances" className="font-semibold text-[var(--primary-strong)] hover:underline">
              Add finances to check affordability
            </Link>
          )}
          {summary.hasBrief && (
            <Link href="/brief" className="font-semibold text-[var(--primary-strong)] hover:underline">
              Edit brief
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
