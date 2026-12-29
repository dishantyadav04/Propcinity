'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Drawer } from 'vaul'
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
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
import { TIER_FAIR, TIER_GREAT, type CriterionKey } from '@/lib/match-score'
import {
  getPropertyScoreTier,
  PILLAR_ORDER,
  type PillarKey,
  type PropertyScoreBreakdown,
  type ScoreTone,
  type SubFactorScore,
} from '@/lib/property-score'

interface PickScoreBadgeProps {
  score: number
  breakdown?: PropertyScoreBreakdown | null
}

const TONE_STYLES: Record<ScoreTone, { className: string; barClass: string }> = {
  success: {
    className: 'text-[var(--success)] bg-[var(--success-light)] border-[var(--success)]',
    barClass: 'bg-[var(--success)]',
  },
  warning: {
    className: 'text-[var(--warning)] bg-[var(--warning-light)] border-[var(--warning)]',
    barClass: 'bg-[var(--warning)]',
  },
  neutral: {
    className: 'text-[var(--text-secondary)] bg-[var(--surface-raised)] border-[var(--text-muted)]',
    barClass: 'bg-[var(--text-muted)]',
  },
  danger: {
    className: 'text-[var(--danger)] bg-[var(--danger-light)] border-[var(--danger)]',
    barClass: 'bg-[var(--danger)]',
  },
}

const CRITERIA_ICONS: Record<CriterionKey, LucideIcon> = {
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
          <span className="w-14 text-right font-mono text-[11px] text-[var(--text-muted)]">
            Wt {Math.round(factor.weight)}%
          </span>
        )}
      </div>
    </div>
  )
}

function ScoreBreakdownBody({ breakdown }: { breakdown: PropertyScoreBreakdown }) {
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

      {/* Warning / Cap Callout */}
      {breakdown.safetyCaps.length > 0 && (
        <div
          role="alert"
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
                  : breakdown.safetyCaps[0].label}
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

      {breakdown.differentCity ? (
        <p className="text-sm text-[var(--text-secondary)]">
          This project is in a different city than the one saved in your buyer brief.
        </p>
      ) : (
        <>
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
              const visibleFactors = pillar.factors.filter(
                (f) => f.specified || pillar.key === 'preferences',
              )
              return (
                <div
                  key={pillar.key}
                  className="space-y-2.5 border-t border-[var(--border)] pt-3 first:border-t-0 first:pt-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <PillarIcon
                        className="h-3.5 w-3.5 text-[var(--primary-strong)]"
                        aria-hidden="true"
                      />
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
        </>
      )}

      {/* Contextual enrichment prompts */}
      {(!breakdown.dataCoverage.hasBrief || !breakdown.dataCoverage.hasFinance) && (
        <div className="space-y-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/70 p-3 text-xs text-[var(--text-secondary)]">
          {!breakdown.dataCoverage.hasBrief && (
            <p>
              Want a personal Match %?{' '}
              <Link
                href="/brief"
                onClick={(e) => e.stopPropagation()}
                className="font-semibold text-[var(--primary-strong)] underline"
              >
                Add your 60-second brief
              </Link>
              .
            </p>
          )}
          {!breakdown.dataCoverage.hasFinance && (
            <p>
              Check EMI comfort &amp; cash readiness:{' '}
              <Link
                href="/profile/preferences#finances"
                onClick={(e) => e.stopPropagation()}
                className="font-semibold text-[var(--primary-strong)] underline"
              >
                Add your finance profile
              </Link>
              .
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
        <span>Indicative decision support — not legal or investment advice.</span>
        <div className="flex items-center gap-3">
          {breakdown.dataCoverage.hasFinance && (
            <Link
              href="/profile/preferences#finances"
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-[var(--primary-strong)] hover:underline"
            >
              Update finances
            </Link>
          )}
          {breakdown.dataCoverage.hasBrief && (
            <Link
              href="/brief"
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-[var(--primary-strong)] hover:underline"
            >
              Edit brief
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia('(max-width: 767px)')
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

function getMobileSnapshot() {
  return window.matchMedia('(max-width: 767px)').matches
}

function getMobileServerSnapshot() {
  return false
}

export default function PickScoreBadge({ score, breakdown }: PickScoreBadgeProps) {
  const [open, setOpen] = useState(false)
  const isMobile = useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getMobileServerSnapshot,
  )
  const panelId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)

  const hasAppliedCap = Boolean(breakdown?.appliedCap)
  const scoreLabel = breakdown?.scoreLabel ?? 'Score'
  const tierMeta = getPropertyScoreTier(score, hasAppliedCap)
  const tier = {
    word: tierMeta.label,
    ...TONE_STYLES[tierMeta.tone],
  }
  const differentCity = Boolean(breakdown?.differentCity)
  const badgeClass = differentCity
    ? 'text-[var(--text-muted)] bg-[var(--surface-raised)] border-[var(--text-muted)]'
    : tier.className

  // Lock background page scroll and listen for Escape while the desktop modal is open
  // so scrolling inside the breakdown never jumps, flips, or scrolls the page behind it.
  useEffect(() => {
    if (!open || isMobile) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      requestAnimationFrame(() => buttonRef.current?.focus())
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, isMobile])

  const closeAndFocus = () => {
    setOpen(false)
    requestAnimationFrame(() => buttonRef.current?.focus())
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)))

  const desktopModal =
    open && breakdown && !isMobile && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4"
            onClick={(event) => {
              event.stopPropagation()
              if (event.target === event.currentTarget) closeAndFocus()
            }}
          >
            <div
              id={panelId}
              role="dialog"
              aria-modal="true"
              aria-label={
                differentCity
                  ? 'Different city explanation'
                  : `Why this project scores ${clampedScore}%`
              }
              className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {differentCity
                      ? 'Different city'
                      : `Propcinity ${scoreLabel} (${clampedScore}%)`}
                  </h2>
                  {!differentCity && (
                    <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                      {tier.word}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeAndFocus}
                  aria-label="Close score explanation"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
                <ScoreBreakdownBody breakdown={breakdown} />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={breakdown ? open : undefined}
        aria-controls={breakdown ? panelId : undefined}
        aria-label={
          breakdown
            ? differentCity
              ? `Different city from your preferences. ${open ? 'Hide' : 'Show'} explanation`
              : `Propcinity ${scoreLabel} ${clampedScore} percent, ${tier.word}. ${open ? 'Hide' : 'Show'} breakdown`
            : undefined
        }
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (breakdown) setOpen((current) => !current)
        }}
        className={cn(
          'inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-xs)] border px-2 py-1 text-xs font-semibold transition-colors duration-150',
          badgeClass,
          breakdown && 'cursor-pointer hover:border-[var(--text-primary)]',
        )}
      >
        {!differentCity ? (
          <>
            <span className="inline-flex items-center rounded-[4px] border border-current bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none tabular-nums">
              {clampedScore}%
            </span>
            {hasAppliedCap ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <span
                aria-hidden="true"
                className="h-2 w-8 shrink-0 overflow-hidden rounded-full border border-current bg-[var(--surface)] p-[1px]"
              >
                <span
                  className={cn('block h-full rounded-full', tier.barClass)}
                  style={{ width: `${clampedScore}%` }}
                />
              </span>
            )}
            <span className="whitespace-nowrap tracking-tight">{tier.word}</span>
          </>
        ) : (
          <span>Different city</span>
        )}
        {breakdown &&
          (open ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ))}
      </button>

      {desktopModal}

      {breakdown && isMobile && (
        <Drawer.Root
          open={open}
          noBodyStyles
          preventScrollRestoration
          onOpenChange={(nextOpen) => {
            if (!nextOpen) closeAndFocus()
          }}
        >
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-[100] bg-black/50" />
            <Drawer.Content className="fixed bottom-0 left-0 right-0 z-[101] flex max-h-[90vh] flex-col rounded-t-[var(--radius-lg)] border-t border-[var(--border)] bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]">
              <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)]" />
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 pb-3 pt-4">
                <div>
                  <Drawer.Title className="text-base font-bold text-[var(--text-primary)]">
                    {differentCity
                      ? 'Different city'
                      : `Propcinity ${scoreLabel} (${clampedScore}%)`}
                  </Drawer.Title>
                  {!differentCity && (
                    <p className="text-xs font-medium text-[var(--text-muted)]">{tier.word}</p>
                  )}
                </div>
                <Drawer.Description className="sr-only">
                  Property score breakdown across preferences, finance, and MahaRERA compliance.
                </Drawer.Description>
                <button
                  type="button"
                  onClick={closeAndFocus}
                  aria-label="Close score explanation"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
                <ScoreBreakdownBody breakdown={breakdown} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
