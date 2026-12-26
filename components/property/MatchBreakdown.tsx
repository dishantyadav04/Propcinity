import Link from 'next/link'
import {
  AlertTriangle,
  Building2,
  Check,
  Clock,
  Home,
  IndianRupee,
  Landmark,
  MapPin,
  Minus,
  Ruler,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Star,
  Target,
  TrendingUp,
  Wallet,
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
import {
  PILLAR_ORDER,
  type PillarKey,
  type PropertyScoreBreakdown,
  type SubFactorScore,
} from '@/lib/property-score'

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

const PILLAR_ICONS: Record<PillarKey, LucideIcon> = {
  preferences: Target,
  financial: Wallet,
  maharera: ShieldCheck,
}

const FACTOR_ICONS: Record<string, LucideIcon> = {
  ...CRITERIA_ICONS,
  fundingReadiness: Wallet,
  emiComfort: IndianRupee,
  carryExposure: Clock,
  marketValue: TrendingUp,
  bankFinancing: Landmark,
  allInEfficiency: Scale,
  reraStanding: ShieldCheck,
  deliveryHealth: Clock,
  legalRecord: ShieldAlert,
  executionTrust: Building2,
}

export function isPropertyScoreBreakdown(
  breakdown: PropertyScoreBreakdown | WeightedMatchBreakdown | null | undefined,
): breakdown is PropertyScoreBreakdown {
  return Boolean(breakdown && 'pillars' in breakdown && 'mode' in breakdown)
}

function statusOf(score: number, noPreference: boolean) {
  if (noPreference) {
    return { Icon: Minus, label: 'Not set', className: 'text-[var(--text-muted)]' }
  }
  if (score >= TIER_GREAT) {
    return { Icon: Check, label: 'Strong', className: 'text-[var(--success)]' }
  }
  if (score >= TIER_FAIR) {
    return { Icon: Minus, label: 'Moderate', className: 'text-[var(--warning)]' }
  }
  return { Icon: X, label: 'Weak', className: 'text-[var(--danger)]' }
}

function barColorOf(score: number, inactive: boolean): string {
  if (inactive) return 'bg-[var(--border-strong)]'
  if (score >= TIER_GREAT) return 'bg-[var(--success)]'
  if (score >= TIER_FAIR) return 'bg-[var(--warning)]'
  return 'bg-[var(--danger)]'
}

function FactorRow({ factor }: { factor: SubFactorScore }) {
  const inactive = !factor.specified
  const { Icon, label: statusLabel, className: statusClass } = statusOf(factor.score, inactive)
  const FactorIcon = FACTOR_ICONS[factor.key] ?? Target
  const barColor = barColorOf(factor.score, inactive)

  return (
    <div className={cn(inactive && 'opacity-60')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <FactorIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">{factor.label}</p>
            <p className="mt-0.5 text-xs leading-snug text-[var(--text-secondary)]">
              {inactive ? 'Not specified' : factor.reason}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Icon className={cn('h-3.5 w-3.5', statusClass)} aria-hidden="true" />
          <span className={cn('text-xs font-semibold', statusClass)}>{statusLabel}</span>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface)] p-[1px]">
          <div
            className={cn('h-full w-full origin-left rounded-full transition-transform duration-200', barColor)}
            style={{ transform: `scaleX(${inactive ? 0 : Math.min(100, factor.score) / 100})` }}
          />
        </div>
        <span className="inline-flex min-w-[2.75rem] items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-[var(--text-primary)] tabular-nums">
          {inactive ? '-' : `${factor.score}%`}
        </span>
        {factor.weight > 0 && (
          <span className="w-16 text-right font-mono text-[11px] text-[var(--text-muted)]">
            Wt {Math.round(factor.weight)}%
          </span>
        )}
      </div>
    </div>
  )
}

function modeBadgeText(breakdown: PropertyScoreBreakdown): string {
  const parts: string[] = []
  if (breakdown.pillars.preferences.active) parts.push('Brief')
  if (breakdown.pillars.financial.active) {
    parts.push(breakdown.dataCoverage.hasFinance ? 'Finance' : 'Market Value')
  }
  if (breakdown.pillars.maharera.active) {
    parts.push(breakdown.dataCoverage.hasReraDossier ? 'MahaRERA' : 'RERA Flag')
  }
  return parts.length > 0 ? parts.join(' + ') : 'Basic Listing'
}

function UnifiedBreakdown({ breakdown }: { breakdown: PropertyScoreBreakdown }) {
  const activePillars = PILLAR_ORDER.map((k) => breakdown.pillars[k]).filter((p) => p.active)

  return (
    <div className="space-y-4">
      {/* Scoring Mode Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
          {modeBadgeText(breakdown)}
        </span>
        {breakdown.dataCoverage.hasReraDossier && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            MahaRERA dossier synced
          </span>
        )}
      </div>

      {/* Safety Cap Callout (when triggered) */}
      {breakdown.safetyCaps.length > 0 && (
        <div
          className={cn(
            'space-y-1.5 rounded-[var(--radius-xs)] border p-3',
            breakdown.safetyCaps.some((c) => c.severity === 'critical')
              ? 'border-[var(--danger)]/35 bg-[var(--danger-light)]/70'
              : 'border-[var(--warning)]/35 bg-[var(--warning-light)]/70',
          )}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                breakdown.safetyCaps.some((c) => c.severity === 'critical')
                  ? 'text-[var(--danger)]'
                  : 'text-[var(--warning)]',
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {breakdown.appliedCap
                  ? `Score capped at ${breakdown.appliedCap.cap}% (raw ${breakdown.uncappedScore}%) — ${breakdown.appliedCap.label}`
                  : `Safety flag noted — ${breakdown.safetyCaps[0].label}`}
              </p>
              {breakdown.safetyCaps.map((cap) => (
                <p key={cap.code} className="text-xs leading-snug text-[var(--text-secondary)]">
                  {cap.detail}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active Pillar Overview Cards */}
      {activePillars.length > 0 && (
        <div
          className={cn(
            'grid gap-2',
            activePillars.length === 3
              ? 'grid-cols-3'
              : activePillars.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-1',
          )}
        >
        {activePillars.map((pillar) => {
          const PillarIcon = PILLAR_ICONS[pillar.key]
          return (
            <div
              key={pillar.key}
              className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5"
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                <PillarIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{pillar.label}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-xs font-bold leading-none text-[var(--text-primary)] tabular-nums">
                  {pillar.score}%
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {pillar.weight}% wt
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface)] p-[1px]">
                <div
                  className={cn('h-full rounded-full', barColorOf(pillar.score, false))}
                  style={{ width: `${Math.min(100, pillar.score)}%` }}
                />
              </div>
            </div>
          )
        })}
        </div>
      )}

      {/* Detailed Pillar Sections */}
      <div className="space-y-4">
        {activePillars.map((pillar) => {
          const PillarIcon = PILLAR_ICONS[pillar.key]
          const visibleFactors = pillar.factors.filter((f) => f.specified || pillar.key === 'preferences')
          return (
            <div
              key={pillar.key}
              className="space-y-2.5 border-t border-[var(--border)] pt-3 first:border-t-0 first:pt-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <PillarIcon className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
                    {pillar.label}
                  </h3>
                </div>
                <span className="font-mono text-xs font-semibold text-[var(--text-secondary)]">
                  {pillar.score}% ({pillar.weight}% weight)
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">{pillar.summary}</p>
              <div className="space-y-2.5 pt-1">
                {visibleFactors.map((factor) => (
                  <FactorRow key={`${pillar.key}-${factor.key}`} factor={factor} />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* Contextual enrichment prompts when user hasn't filled Brief or Finance */}
      {(!breakdown.dataCoverage.hasBrief || !breakdown.dataCoverage.hasFinance) && (
        <div className="space-y-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/70 p-3 text-xs text-[var(--text-secondary)]">
          {!breakdown.dataCoverage.hasBrief && (
            <p>
              Want a personal Match %?{' '}
              <Link href="/brief" className="font-semibold text-[var(--primary-strong)] underline">
                Add your 60-second brief
              </Link>
              .
            </p>
          )}
          {!breakdown.dataCoverage.hasFinance && (
            <p>
              Check EMI comfort &amp; cash readiness:{' '}
              <Link href="/loans/affordability" className="font-semibold text-[var(--primary-strong)] underline">
                Add your finance profile
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <p className="border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
        Combines buyer brief preferences, financial readiness &amp; market value, and MahaRERA compliance signals.
        Indicative decision support — not legal or investment advice.
      </p>
    </div>
  )
}

function LegacyBreakdown({ breakdown }: { breakdown: WeightedMatchBreakdown }) {
  return (
    <div className="space-y-4">
      {CRITERIA_ORDER.map((key) => {
        const detail = breakdown.criteria[key]
        const noPreference = !detail.specified
        const { Icon, label: statusLabel, className: statusClass } = statusOf(detail.score, noPreference)
        const CriterionIcon = CRITERIA_ICONS[key]
        const barColor = barColorOf(detail.score, noPreference)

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

/**
 * The score breakdown used by the card popover, the mobile sheet
 * and the project detail page. Supports both the unified 3-pillar breakdown
 * and the legacy WeightedMatchBreakdown.
 */
export default function MatchBreakdown({
  breakdown,
}: {
  breakdown: PropertyScoreBreakdown | WeightedMatchBreakdown
}) {
  if (isPropertyScoreBreakdown(breakdown)) {
    return <UnifiedBreakdown breakdown={breakdown} />
  }
  return <LegacyBreakdown breakdown={breakdown} />
}
