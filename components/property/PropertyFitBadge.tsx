'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Drawer } from 'vaul'
import { ChevronDown, ChevronUp, ShieldAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import MatchBreakdown, { isPropertyScoreBreakdown } from '@/components/property/MatchBreakdown'
import {
  TIER_FAIR,
  TIER_GOOD,
  TIER_GREAT,
  type WeightedMatchBreakdown,
} from '@/lib/match-score'
import type { PropertyScoreBreakdown } from '@/lib/property-score'

interface PropertyFitBadgeProps {
  score: number
  breakdown?: PropertyScoreBreakdown | WeightedMatchBreakdown | null
}

function tierOf(score: number, isUniversal: boolean, hasAppliedCap: boolean) {
  if (hasAppliedCap) {
    return {
      word: score < TIER_GOOD ? 'Capped' : 'Flagged',
      className:
        score < TIER_GOOD
          ? 'text-[var(--danger)] bg-[var(--danger-light)] border-[var(--danger)]/35'
          : 'text-[var(--warning)] bg-[var(--warning-light)] border-[var(--warning)]/35',
      barClass: score < TIER_GOOD ? 'bg-[var(--danger)]' : 'bg-[var(--warning)]',
    }
  }
  if (score >= TIER_GREAT) {
    return {
      word: isUniversal ? 'Strong score' : 'Strong fit',
      className: 'text-[var(--success)] bg-[var(--success-light)] border-[var(--success)]/30',
      barClass: 'bg-[var(--success)]',
    }
  }
  if (score >= TIER_GOOD) {
    return {
      word: isUniversal ? 'Good score' : 'Good fit',
      className: 'text-[var(--warning)] bg-[var(--warning-light)] border-[var(--warning)]/30',
      barClass: 'bg-[var(--warning)]',
    }
  }
  return {
    word: score >= TIER_FAIR
      ? (isUniversal ? 'Fair score' : 'Partial fit')
      : (isUniversal ? 'Low score' : 'Low fit'),
    className: 'text-[var(--text-secondary)] bg-[var(--surface-raised)] border-[var(--border-strong)]',
    barClass: 'bg-[var(--text-muted)]',
  }
}

export default function PropertyFitBadge({ score, breakdown }: PropertyFitBadgeProps) {
  const [open, setOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [popover, setPopover] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null)
  const panelId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const unified = isPropertyScoreBreakdown(breakdown) ? breakdown : null
  const isUniversal = unified?.mode === 'universal'
  const hasAppliedCap = Boolean(unified?.appliedCap)
  const scoreLabel = unified?.scoreLabel ?? 'Match'
  const tier = tierOf(score, isUniversal, hasAppliedCap)

  const differentCity = isPropertyScoreBreakdown(breakdown)
    ? breakdown.differentCity
    : Boolean(breakdown && Object.values(breakdown.criteria).every(c => c.reason === 'Different city'))
  const badgeClass = differentCity
    ? 'text-[var(--text-muted)] bg-[var(--surface-raised)] border-[var(--border-strong)]'
    : tier.className

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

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
            }
      )
    }

    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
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
    open &&
    breakdown &&
    !isMobile &&
    popover &&
    typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={differentCity ? 'Different city explanation' : `Why this project scores ${clampedScore}%`}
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
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {differentCity ? 'Different city' : `${scoreLabel} breakdown (${clampedScore}%)`}
              </h2>
              <button
                type="button"
                onClick={closeAndFocus}
                aria-label="Close score explanation"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <MatchBreakdown breakdown={breakdown} />
          </div>,
          document.body
        )
      : null

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={breakdown ? open : undefined}
        aria-controls={breakdown ? panelId : undefined}
        aria-label={
          breakdown
            ? differentCity
              ? `Different city from your preferences. ${open ? 'Hide' : 'Show'} explanation`
              : `${scoreLabel} ${clampedScore} percent, ${tier.word}. ${open ? 'Hide' : 'Show'} breakdown`
            : undefined
        }
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (breakdown) setOpen((current) => !current)
        }}
        className={cn(
          'inline-flex min-h-8 items-center gap-2 rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150',
          badgeClass,
          breakdown && 'cursor-pointer hover:border-[var(--text-primary)]/40'
        )}
      >
        {!differentCity && (
          hasAppliedCap ? (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <span
              aria-hidden="true"
              className="h-1.5 w-7 overflow-hidden rounded-[2px] bg-black/10"
            >
              <span
                className={cn('block h-full', tier.barClass)}
                style={{ width: `${clampedScore}%` }}
              />
            </span>
          )
        )}
        <span className="inline-flex items-baseline gap-1.5">
          {differentCity ? (
            'Different city'
          ) : (
            <>
              <span className="font-mono font-semibold">{clampedScore}%</span>
              <span>{tier.word}</span>
            </>
          )}
        </span>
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
                <Drawer.Title className="text-base font-bold text-[var(--text-primary)]">
                  {differentCity ? 'Different city' : `${scoreLabel} breakdown (${clampedScore}%)`}
                </Drawer.Title>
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
                <MatchBreakdown breakdown={breakdown} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
