import {
  Building2,
  Check,
  Clock,
  Home,
  IndianRupee,
  MapPin,
  Minus,
  Ruler,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { CRITERIA_LABELS, CRITERIA_ORDER } from '@/lib/match-labels'
import {
  TIER_FAIR,
  TIER_GREAT,
  type CriterionKey,
  type WeightedMatchBreakdown,
} from '@/lib/match-score'

/** Shared so the homepage explainer uses the same icons as the panel. */
export const CRITERIA_ICONS: Record<CriterionKey, LucideIcon> = {
  location: MapPin,
  budget: IndianRupee,
  bhk: Home,
  timeline: Clock,
  propertyType: Building2,
  preferences: Star,
  pricePerSqft: Ruler,
}

function statusOf(score: number, noPreference: boolean) {
  if (noPreference) {
    return { Icon: Minus, label: 'No preference', className: 'text-[var(--text-muted)]' }
  }
  if (score >= TIER_GREAT) {
    return { Icon: Check, label: 'Matches', className: 'text-[var(--success)]' }
  }
  if (score >= TIER_FAIR) {
    return { Icon: Minus, label: 'Partial', className: 'text-[var(--warning)]' }
  }
  return { Icon: X, label: 'Mismatch', className: 'text-[var(--danger)]' }
}

/**
 * The Match % breakdown used by the card popover, the mobile sheet
 * and the project detail page. Keep all three in sync from this one component.
 */
export default function MatchBreakdown({ breakdown }: { breakdown: WeightedMatchBreakdown }) {
  return (
    <div className="space-y-4">
      {CRITERIA_ORDER.map((key) => {
        const detail = breakdown.criteria[key]
        const noPreference = !detail.specified
        const { Icon, label: statusLabel, className: statusClass } = statusOf(detail.score, noPreference)
        const CriterionIcon = CRITERIA_ICONS[key]
        const barColor = noPreference
          ? 'bg-[var(--border-strong)]'
          : detail.score >= TIER_GREAT
            ? 'bg-[var(--success)]'
            : detail.score >= TIER_FAIR
              ? 'bg-[var(--warning)]'
              : 'bg-[var(--danger)]'

        return (
          <div key={key} className={cn(noPreference && 'opacity-60')}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2">
                <CriterionIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--text-primary)]">{CRITERIA_LABELS[key]}</p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {noPreference ? 'Not specified' : detail.reason}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Icon className={cn('h-4 w-4', statusClass)} aria-hidden="true" />
                <span className={cn('text-xs font-bold', statusClass)}>{statusLabel}</span>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-raised)]">
                <div
                  className={cn('h-full w-full origin-left rounded-full transition-transform duration-200', barColor)}
                  style={{ transform: `scaleX(${noPreference ? 0 : Math.min(100, detail.score) / 100})` }}
                />
              </div>
              <span className="w-9 text-right font-mono text-xs font-semibold text-[var(--text-primary)]">
                {noPreference ? '-' : `${detail.score}%`}
              </span>
              <span className="w-18 text-right font-mono text-xs text-[var(--text-muted)]">
                Weight {Math.round(detail.weight)}%
              </span>
            </div>
          </div>
        )
      })}

      {breakdown.noPreferences && (
        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Add preferences for a personalised score.
          </p>
        </div>
      )}

      {breakdown.qualityMultiplier < 1 && (
        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] p-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Adjusted down for RERA registration status and litigation flags.
          </p>
        </div>
      )}

      <p className="border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
        Match % shows fit with the preferences you gave us. It isn&apos;t a legal check or an investment
        return estimate.
      </p>
    </div>
  )
}
