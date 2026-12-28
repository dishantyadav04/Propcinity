'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Drawer } from 'vaul'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import MatchBreakdown from '@/components/property/MatchBreakdown'
import {
  evaluateProjectFit,
  type FitCheckItem,
  type FitCheckStatus,
  type ProjectFitSummary,
} from '@/lib/fit-checks'
import type { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import type { StoredFinance } from '@/lib/finance-profile'

interface PropertyFitBadgeProps {
  project: Project
  intent?: UserIntent | null
  finance?: StoredFinance | null
  fitSummary?: ProjectFitSummary | null
  /** Compact inline mode for list rows; default shows up to 4 plain facts directly. */
  compact?: boolean
}

const CHECK_VISUAL: Record<
  FitCheckStatus,
  { Icon: typeof CheckCircle2; statusWord: string; className: string }
> = {
  fits: {
    Icon: CheckCircle2,
    statusWord: 'Fits',
    className: 'text-[var(--success)]',
  },
  does_not_fit: {
    Icon: XCircle,
    statusWord: 'Does not fit',
    className: 'text-[var(--danger)]',
  },
  unknown: {
    Icon: HelpCircle,
    statusWord: 'Not known',
    className: 'text-[var(--text-muted)]',
  },
}

function FitFactChip({ item }: { item: FitCheckItem }) {
  const { Icon, statusWord, className } = CHECK_VISUAL[item.status]
  return (
    <li className="flex items-start gap-1.5 text-xs leading-snug text-[var(--text-primary)]">
      <Icon className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', className)} aria-hidden="true" />
      <span className="min-w-0">
        <span className="sr-only">{statusWord}: </span>
        <span>{item.text}</span>
        {item.status === 'unknown' && (
          <span className="ml-1 text-[var(--text-muted)]">(not known)</span>
        )}
      </span>
    </li>
  )
}

export default function PropertyFitBadge({
  project,
  intent,
  finance,
  fitSummary,
  compact = false,
}: PropertyFitBadgeProps) {
  const [open, setOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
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

  const summary = fitSummary ?? evaluateProjectFit(project, intent, { finance })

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
      const openAbove = spaceBelow < 340 && spaceAbove > spaceBelow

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

  if (!summary.hasBrief && !summary.hasFinance) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href="/brief"
          onClick={(event) => event.stopPropagation()}
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Set your brief to check fit</span>
        </Link>
        <Link
          href="/profile/preferences#finances"
          onClick={(event) => event.stopPropagation()}
          className="inline-flex min-h-9 items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--primary-strong)] hover:underline"
        >
          Add finances to check affordability
        </Link>
      </div>
    )
  }

  const desktopPanel =
    open && !isMobile && popover && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={`Brief fit checks for ${project.name}`}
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
                  How this fits your brief
                </h2>
                <p className="text-xs text-[var(--text-muted)]">{project.name}</p>
              </div>
              <button
                type="button"
                onClick={closeAndFocus}
                aria-label="Close fit checks"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <MatchBreakdown fitSummary={summary} />
          </div>,
          document.body,
        )
      : null

  if (compact) {
    return (
      <div ref={wrapRef} className="relative">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setOpen((current) => !current)
          }}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)]"
        >
          <span>Brief fit</span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </button>

        {desktopPanel}

        {isMobile && (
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
                      How this fits your brief
                    </Drawer.Title>
                    <p className="text-xs text-[var(--text-muted)]">{project.name}</p>
                  </div>
                  <Drawer.Description className="sr-only">
                    Brief fit checks and MahaRERA status for {project.name}.
                  </Drawer.Description>
                  <button
                    type="button"
                    onClick={closeAndFocus}
                    aria-label="Close fit checks"
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
                  <MatchBreakdown fitSummary={summary} />
                </div>
              </Drawer.Content>
            </Drawer.Portal>
          </Drawer.Root>
        )}
      </div>
    )
  }

  return (
    <div ref={wrapRef} className="space-y-2">
      <ul aria-label="Brief fit checks" className="grid grid-cols-1 gap-1.5">
        {summary.cardChecks.map((item) => (
          <FitFactChip key={item.key} item={item} />
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {summary.checks.length > summary.cardChecks.length && (
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setOpen((current) => !current)
            }}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
          >
            <span>All fit checks</span>
            {open ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
        {!summary.hasFinance && (
          <Link
            href="/profile/preferences#finances"
            onClick={(event) => event.stopPropagation()}
            className="inline-flex min-h-8 items-center text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--primary-strong)] hover:underline"
          >
            Add finances to check affordability
          </Link>
        )}
      </div>
      {desktopPanel}
      {isMobile && summary.checks.length > summary.cardChecks.length && (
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
                    How this fits your brief
                  </Drawer.Title>
                  <p className="text-xs text-[var(--text-muted)]">{project.name}</p>
                </div>
                <Drawer.Description className="sr-only">
                  Brief fit checks and MahaRERA status for {project.name}.
                </Drawer.Description>
                <button
                  type="button"
                  onClick={closeAndFocus}
                  aria-label="Close fit checks"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
                <MatchBreakdown fitSummary={summary} />
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
