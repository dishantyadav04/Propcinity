'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Drawer } from 'vaul'
import {
  ChevronDown,
  ChevronUp,
  Target,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import MatchBreakdown from '@/components/property/MatchBreakdown'
import {
  TIER_FAIR,
  TIER_GOOD,
  TIER_GREAT,
  type WeightedMatchBreakdown,
} from '@/lib/match-score'

interface PropertyFitBadgeProps {
  score: number
  breakdown?: WeightedMatchBreakdown | null
}

function tierOf(score: number) {
  if (score >= TIER_GREAT) {
    return {
      word: 'Strong',
      className: 'text-[var(--success)] bg-[var(--success-light)] border-[var(--success)]/30',
    }
  }
  if (score >= TIER_GOOD) {
    return {
      word: 'Good',
      className: 'text-[var(--warning)] bg-[var(--warning-light)] border-[var(--warning)]/30',
    }
  }
  return {
    word: score >= TIER_FAIR ? 'Partial' : 'Low',
    className: 'text-[var(--text-secondary)] bg-[var(--surface-raised)] border-[var(--border-strong)]',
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
  const tier = tierOf(score)
  // The scorer hard-filters on city and returns 0 with every reason "Different city".
  // Showing "0% match" reads like a bad project; say why it is excluded instead.
  const differentCity = Boolean(
    breakdown && Object.values(breakdown.criteria).every(c => c.reason === 'Different city')
  )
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

      const width = Math.min(320, window.innerWidth - 32)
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
            aria-label={differentCity ? 'Different city — why this is excluded' : `Why this is ${score}%`}
            className="fixed z-[100] overflow-y-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-lg)]"
            style={{
              left: popover.left,
              top: popover.top,
              bottom: popover.bottom,
              width: popover.width,
              maxHeight: popover.maxHeight,
            }}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {differentCity ? 'Different city' : `Why this is ${score}%`}
              </h2>
              <button
                type="button"
                onClick={closeAndFocus}
                aria-label="Close Match % explanation"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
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
              : `Match ${score} percent, ${tier.word}. ${open ? 'Hide' : 'Show'} breakdown`
            : undefined
        }
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (breakdown) setOpen((current) => !current)
        }}
        className={cn(
          'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-all',
          badgeClass,
          breakdown && 'cursor-pointer hover:opacity-80'
        )}
      >
        <Target className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {differentCity ? 'Different city' : `${score}% match · ${tier.word}`}
        </span>
        {breakdown &&
          (open ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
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
            <Drawer.Content className="fixed bottom-0 left-0 right-0 z-[101] flex max-h-[90vh] flex-col rounded-t-[20px] border-t border-[var(--border)] bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]">
              <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border)]" />
              <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-4">
                <Drawer.Title className="text-base font-bold text-[var(--text-primary)]">
                  {differentCity ? 'Different city' : `Why this is ${score}%`}
                </Drawer.Title>
                <Drawer.Description className="sr-only">
                  Match % breakdown by preference.
                </Drawer.Description>
                <button
                  type="button"
                  onClick={closeAndFocus}
                  aria-label="Close Match % explanation"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2">
                <MatchBreakdown breakdown={breakdown} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
