'use client'

import { useId, useRef, useState } from 'react'
import Link from 'next/link'
import { JOURNEY_STAGES, type JourneyStageId } from './journey-data'

interface JourneyBuildingProps {
  onTalkToAdvisor: () => void
}

/**
 * Architectural elevation visual: four stacked floors representing the four
 * stages of buying a Pune home, from Choose on the ground floor to Possession
 * at the top. Fully keyboard-operable (ArrowUp/ArrowDown/Home/End) and screen
 * reader accessible via standard ARIA tabs.
 */
export default function JourneyBuilding({ onTalkToAdvisor }: JourneyBuildingProps) {
  const [selectedId, setSelectedId] = useState<JourneyStageId>('choose')
  const baseId = useId()
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  // Visual stacking: Top floor (4: Possession) down to Ground floor (1: Choose)
  const floorsTopDown = [...JOURNEY_STAGES].reverse()
  const selectedStage =
    JOURNEY_STAGES.find((stage) => stage.id === selectedId) ?? JOURNEY_STAGES[0]

  const handleFloorKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = (index + 1) % floorsTopDown.length
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + floorsTopDown.length) % floorsTopDown.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = floorsTopDown.length - 1
    } else {
      return
    }
    event.preventDefault()
    const nextStage = floorsTopDown[nextIndex]
    setSelectedId(nextStage.id)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <aside
      aria-label="Sample home buying journey building"
      className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)]"
    >
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
        <p className="text-sm font-bold text-[var(--text-primary)]">
          My home journey
        </p>
        <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-0.5 font-mono text-xs text-[var(--text-muted)]">
          Sample journey
        </span>
      </div>

      {/* Interactive Architectural Building Elevation */}
      <div className="px-5 pt-5 pb-4">
        {/* Crisp architectural roofline & parapet SVG */}
        <svg
          viewBox="0 0 360 32"
          className="block h-7 w-full text-[var(--border-strong)]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M16 31 L16 14 L82 14 L82 6 L278 6 L278 14 L344 14 L344 31"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <line x1="104" y1="6" x2="104" y2="14" stroke="currentColor" strokeWidth="1" />
          <line x1="256" y1="6" x2="256" y2="14" stroke="currentColor" strokeWidth="1" />
          <line x1="4" y1="31" x2="356" y2="31" stroke="currentColor" strokeWidth="1.5" />
        </svg>

        {/* Four selectable floors (top floor down to ground floor) */}
        <div
          role="tablist"
          aria-label="Home buying stages by floor"
          aria-orientation="vertical"
          className="divide-y divide-[var(--border-strong)] border-x border-b border-[var(--border-strong)] bg-[var(--background)]/50"
        >
          {floorsTopDown.map((stage, idx) => {
            const isSelected = stage.id === selectedId
            const tabId = `${baseId}-tab-${stage.id}`
            const panelId = `${baseId}-panel-${stage.id}`

            return (
              <button
                key={stage.id}
                ref={(el) => {
                  tabRefs.current[idx] = el
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setSelectedId(stage.id)}
                onKeyDown={(e) => handleFloorKeyDown(e, idx)}
                className={`group flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary-strong)] ${
                  isSelected
                    ? 'bg-[var(--primary-strong)] text-white'
                    : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--surface-raised)]/80'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border font-mono text-xs font-semibold ${
                      isSelected
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    F{stage.floorNumber}
                  </span>
                  <div className="min-w-0">
                    <span
                      className="block text-sm font-bold leading-tight"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {stage.title}
                    </span>
                    <span
                      className={`block text-xs ${
                        isSelected ? 'text-white/85' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {stage.floorLabel}
                    </span>
                  </div>
                </div>

                {/* Architectural window bay motif */}
                <svg
                  viewBox="0 0 84 20"
                  className={`h-5 w-20 shrink-0 ${
                    isSelected ? 'text-white/85' : 'text-[var(--border-strong)]'
                  }`}
                  fill="none"
                  aria-hidden="true"
                >
                  <rect x="1" y="2" width="16" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
                  <rect x="23" y="2" width="16" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
                  <rect x="45" y="2" width="16" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
                  <rect x="67" y="2" width="16" height="16" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
                </svg>
              </button>
            )
          })}
        </div>

        {/* Plinth / groundline SVG */}
        <svg
          viewBox="0 0 360 12"
          className="block h-3 w-full text-[var(--border-strong)]"
          fill="none"
          aria-hidden="true"
        >
          <rect x="8" y="0" width="344" height="5" fill="currentColor" opacity="0.22" />
          <line x1="0" y1="8" x2="360" y2="8" stroke="currentColor" strokeWidth="1.5" />
        </svg>

        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Select any floor to see what happens at that stage.
        </p>
      </div>

      {/* Selected Floor Detail Panel */}
      <div
        id={`${baseId}-panel-${selectedStage.id}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${selectedStage.id}`}
        className="space-y-3 border-t border-[var(--border)] bg-[var(--background)]/60 px-5 py-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            className="text-base font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Stage {selectedStage.floorNumber}: {selectedStage.title}
          </h2>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {selectedStage.floorLabel}
          </span>
        </div>

        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          {selectedStage.shortSummary}
        </p>

        <dl className="space-y-2 border-t border-[var(--border)] pt-3 text-xs">
          <div>
            <dt className="font-semibold text-[var(--text-primary)]">Sample current step</dt>
            <dd className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
              {selectedStage.sampleStatus}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-[var(--text-primary)]">Sample next action</dt>
            <dd className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
              {selectedStage.sampleNextAction}
            </dd>
          </div>
        </dl>

        <div className="pt-1">
          {selectedStage.opensAdvisor ? (
            <button
              type="button"
              onClick={onTalkToAdvisor}
              className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
            >
              {selectedStage.actionLabel}
            </button>
          ) : (
            <Link
              href={selectedStage.actionHref ?? '/explore'}
              className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
            >
              {selectedStage.actionLabel}
            </Link>
          )}
        </div>
      </div>
    </aside>
  )
}
