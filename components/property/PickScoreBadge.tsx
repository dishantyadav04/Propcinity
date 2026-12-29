'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Drawer } from 'vaul'
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  getPropertyScoreTier,
  PILLAR_LABELS,
  PILLAR_ORDER,
  type PropertyScoreBreakdown,
  type ScoreTone,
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

function ScoreBreakdownBody({ breakdown }: { breakdown: PropertyScoreBreakdown }) {
  const activePillars = PILLAR_ORDER.map((key) => breakdown.pillars[key]).filter(
    (pillar) => pillar && pillar.active && pillar.weight > 0,
  )

  return (
    <div className="space-y-4">
      {breakdown.safetyCaps.length > 0 && (
        <div className="space-y-2">
          {breakdown.safetyCaps.map((cap) => {
            const isCritical = cap.severity === 'critical'
            const WarnIcon = isCritical ? ShieldAlert : AlertTriangle
            return (
              <div
                key={cap.code}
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
                  <p className="font-bold text-[var(--text-primary)]">{cap.label}</p>
                  <p className="leading-snug text-[var(--text-secondary)]">{cap.detail}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {breakdown.differentCity ? (
        <p className="text-sm text-[var(--text-secondary)]">
          This project is in a different city than the one saved in your buyer brief.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {activePillars.map((pillar) => {
            const pct = Math.max(0, Math.min(100, Math.round(pillar.score)))
            const tone = getPropertyScoreTier(pct, false).tone
            return (
              <li key={pillar.key} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      {PILLAR_LABELS[pillar.key] ?? pillar.label}
                    </p>
                    {pillar.summary && (
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{pillar.summary}</p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
                    {pct}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-raised)]">
                  <div
                    className={cn('h-full rounded-full', TONE_STYLES[tone].barClass)}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {pillar.factors.length > 0 && (
                  <ul className="space-y-1 pt-0.5">
                    {pillar.factors.slice(0, 4).map((factor) => (
                      <li
                        key={factor.key}
                        className="flex items-start justify-between gap-2 text-[11px] text-[var(--text-secondary)]"
                      >
                        <span className="min-w-0">
                          <span className="font-semibold text-[var(--text-primary)]">{factor.label}:</span>{' '}
                          {factor.reason}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[var(--text-muted)]">
                          {Math.round(factor.score)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
        <span>
          {breakdown.dataCoverage.hasBrief
            ? 'Personalized to your saved brief'
            : 'Score based on market & RERA data'}
          {breakdown.dataCoverage.hasFinance ? ' & finances' : ''}.
        </span>
        <div className="flex items-center gap-3">
          {!breakdown.dataCoverage.hasFinance && (
            <Link
              href="/profile/preferences#finances"
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-[var(--primary-strong)] hover:underline"
            >
              Add finances
            </Link>
          )}
          <Link
            href="/brief"
            onClick={(e) => e.stopPropagation()}
            className="font-semibold text-[var(--primary-strong)] hover:underline"
          >
            {breakdown.dataCoverage.hasBrief ? 'Edit brief' : 'Set brief'}
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function PickScoreBadge({ score, breakdown }: PickScoreBadgeProps) {
  const [open, setOpen] = useState(false)
  const isMobile = useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getMobileServerSnapshot,
  )
  const [popover, setPopover] = useState<{
    left: number
    top?: number
    bottom?: number
    width: number
    maxHeight: number
  } | null>(null)
  const panelId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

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

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      requestAnimationFrame(() => buttonRef.current?.focus())
    }

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  useEffect(() => {
    if (!open || isMobile) return

    const update = () => {
      const rect = buttonRef.current?.getBoundingClientRect()
      if (!rect) return

      const width = Math.min(380, window.innerWidth - 32)
      const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16))
      const spaceBelow = window.innerHeight - rect.bottom - 16
      const spaceAbove = rect.top - 16
      const openAbove = spaceBelow < 360 && spaceAbove > spaceBelow

      setPopover(
        openAbove
          ? {
              left,
              bottom: window.innerHeight - rect.top + 8,
              width,
              maxHeight: Math.max(200, spaceAbove - 8),
            }
          : {
              left,
              top: rect.bottom + 8,
              width,
              maxHeight: Math.max(200, spaceBelow - 8),
            },
      )
    }

    const raf = requestAnimationFrame(update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, isMobile])

  const closeAndFocus = () => {
    setOpen(false)
    requestAnimationFrame(() => buttonRef.current?.focus())
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)))

  const desktopPanel =
    open && breakdown && !isMobile && popover && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={
              differentCity
                ? 'Different city explanation'
                : `Why this project scores ${clampedScore}%`
            }
            className="fixed z-[100] overflow-y-auto rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-lg)]"
            style={{
              left: popover.left,
              top: popover.top,
              bottom: popover.bottom,
              width: popover.width,
              maxHeight: popover.maxHeight,
            }}
          >
            <div className="mb-3 flex items-start justify-between gap-3 border-b border-[var(--border)] pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  {differentCity
                    ? 'Different city'
                    : `Propcinity ${scoreLabel} (${clampedScore}%)`}
                </h2>
                {!differentCity && (
                  <p className="text-xs font-medium text-[var(--text-muted)]">{tier.word}</p>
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
            <ScoreBreakdownBody breakdown={breakdown} />
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={wrapRef} className="relative shrink-0">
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

      {desktopPanel}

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
              <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
                <ScoreBreakdownBody breakdown={breakdown} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
