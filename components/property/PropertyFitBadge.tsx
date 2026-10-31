'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Drawer } from 'vaul'
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Home,
  IndianRupee,
  MapPin,
  Minus,
  Star,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  TIER_FAIR,
  TIER_GOOD,
  TIER_GREAT,
  type CriterionKey,
  type WeightedMatchBreakdown,
} from '@/lib/match-score'

interface PropertyFitBadgeProps {
  score: number
  breakdown?: WeightedMatchBreakdown | null
}

const CRITERIA_LABELS: Record<CriterionKey, string> = {
  location: 'Location',
  budget: 'Budget',
  bhk: 'Configuration',
  timeline: 'Possession timeline',
  propertyType: 'Property type',
  preferences: 'Amenity preferences',
}

const CRITERIA_ICONS: Record<CriterionKey, LucideIcon> = {
  location: MapPin,
  budget: IndianRupee,
  bhk: Home,
  timeline: Clock,
  propertyType: Building2,
  preferences: Star,
}

const CRITERIA_ORDER: CriterionKey[] = [
  'location',
  'budget',
  'bhk',
  'timeline',
  'propertyType',
  'preferences',
]

const NO_PREFERENCE_RE = /^No .*(specified|preference)/i

function isNoPreference(reason: string) {
  return NO_PREFERENCE_RE.test(reason) || reason === 'No intent data'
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

function BreakdownContent({
  score,
  breakdown,
}: {
  score: number
  breakdown: WeightedMatchBreakdown
}) {
  return (
    <div className="space-y-4">
      {CRITERIA_ORDER.map((key) => {
        const detail = breakdown.criteria[key]
        const noPreference = isNoPreference(detail.reason)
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
                    {noPreference ? 'No preference given' : detail.reason}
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
                  className={cn('h-full rounded-full transition-all', barColor)}
                  style={{ width: noPreference ? '0%' : `${Math.min(100, detail.score)}%` }}
                />
              </div>
              <span className="w-9 text-right text-xs font-bold text-[var(--text-primary)]">
                {noPreference ? '—' : `${detail.score}%`}
              </span>
              <span className="w-16 text-right text-xs text-[var(--text-muted)]">
                Weight {detail.weight}%
              </span>
            </div>
          </div>
        )
      })}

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

export default function PropertyFitBadge({ score, breakdown }: PropertyFitBadgeProps) {
  const [open, setOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [popover, setPopover] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null)
  const panelId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const tier = tierOf(score)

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
            aria-label={`Why this is ${score}%`}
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
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Why this is {score}%</h2>
              <button
                type="button"
                onClick={closeAndFocus}
                aria-label="Close Match % explanation"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <BreakdownContent score={score} breakdown={breakdown} />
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
            ? `Match ${score} percent, ${tier.word}. ${open ? 'Hide' : 'Show'} breakdown`
            : undefined
        }
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (breakdown) setOpen((current) => !current)
        }}
        className={cn(
          'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-all',
          tier.className,
          breakdown && 'cursor-pointer hover:opacity-80'
        )}
      >
        <Target className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {score}% match · {tier.word}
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
          onOpenChange={(nextOpen) => {
            if (!nextOpen) closeAndFocus()
          }}
        >
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm" />
            <Drawer.Content className="fixed bottom-0 left-0 right-0 z-[101] flex max-h-[90vh] flex-col rounded-t-[20px] border-t border-[var(--border)] bg-[var(--surface)] focus:outline-none">
              <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border)]" />
              <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-4">
                <Drawer.Title className="text-base font-bold text-[var(--text-primary)]">
                  Why this is {score}%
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
                <BreakdownContent score={score} breakdown={breakdown} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
