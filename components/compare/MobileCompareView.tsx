'use client'

import { Fragment } from 'react'
import type React from 'react'
import { MapPin } from 'lucide-react'
import type { Project } from '@/types/project'
import { formatINR } from '@/lib/finance-calculations'
import GuestGate from '@/components/ui/GuestGate'
import { ProjectAvatar, type Row } from './compare-helpers'

interface MobileCompareViewProps {
  projects: Project[]
  freeRows: Row[]
  lockedRows: Row[]
  priceFrom: (p: Project) => number | null
  removeButton: (p: Project, placement?: 'center' | 'corner' | 'icon') => React.ReactNode
  differs: (row: Row) => boolean
  showSection: (list: Row[], index: number, prevRow?: Row) => boolean
  rowHeading: (row: Row, isDifferent: boolean) => React.ReactNode
  renderMobileRowItem: (row: Row, p: Project) => React.ReactNode
}

export function MobileCompareView({
  projects,
  freeRows,
  lockedRows,
  priceFrom,
  removeButton,
  differs,
  showSection,
  rowHeading,
  renderMobileRowItem,
}: MobileCompareViewProps) {
  return (
    <div className="md:hidden space-y-3">
      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--text-secondary)]">Projects</h3>
          <span className="text-xs font-bold text-[var(--text-muted)]">
            {projects.length} selected
          </span>
        </div>
        <ul className="mt-3 space-y-2.5">
          {projects.map((p) => {
            const price = priceFrom(p)
            const reraLabel =
              p.reraStatus === 'registered'
                ? 'RERA registered'
                : p.reraStatus === 'expired'
                  ? 'RERA expired'
                  : p.reraStatus === 'not_registered'
                    ? 'RERA not registered'
                    : null
            return (
              <li
                key={p.id}
                className="grid grid-cols-[56px_minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3"
              >
                <div className="row-span-3 flex items-center self-center">
                  <ProjectAvatar project={p} size={56} />
                </div>

                <p
                  className="col-start-2 row-start-1 line-clamp-2 min-w-0 pr-1 text-sm font-bold leading-snug text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {p.name}
                </p>
                <div className="col-start-3 row-start-1 self-start justify-self-end">
                  {removeButton(p, 'corner')}
                </div>

                <p className="col-span-2 col-start-2 row-start-2 flex min-w-0 items-center gap-1 text-xs text-[var(--text-muted)]">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{p.location}</span>
                </p>

                <div className="col-span-2 col-start-2 row-start-3 flex items-center justify-between gap-2">
                  {price !== null ? (
                    <span className="whitespace-nowrap rounded-full bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--primary-strong)]">
                      From {formatINR(price)}
                    </span>
                  ) : (
                    <span />
                  )}
                  {reraLabel && (
                    <span
                      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        p.reraStatus === 'registered'
                          ? 'bg-[var(--success-light)] text-[var(--success)]'
                          : 'bg-[var(--danger-light)] text-[var(--danger)]'
                      }`}
                    >
                      {reraLabel}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {freeRows.map((row, i) => {
        const isDifferent = differs(row)
        return (
          <Fragment key={`${row.label}-${i}`}>
            {showSection(freeRows, i) && (
              <h2 className="px-1 pt-3 text-xs font-bold text-[var(--text-primary)]">
                {row.section}
              </h2>
            )}
            <section
              aria-labelledby={`compare-row-${i}`}
              className={`rounded-[var(--radius)] border border-[var(--border)] p-4 ${
                isDifferent ? 'bg-[var(--primary-glow)]' : 'bg-[var(--surface)]'
              }`}
            >
              <h3
                id={`compare-row-${i}`}
                className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]"
              >
                {rowHeading(row, isDifferent)}
              </h3>
              {row.fullRow ? (
                <div className="mt-3">{row.fullRow}</div>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {projects.map((p) => renderMobileRowItem(row, p))}
                </ul>
              )}
            </section>
          </Fragment>
        )
      })}

      {lockedRows.length > 0 && (
        <GuestGate
          isGuest={true}
          label={`${lockedRows.length} more comparison rows, sign up to unlock`}
          blur={true}
        >
          <div className="space-y-3">
            {lockedRows.map((row, i) => {
              const isDifferent = differs(row)
              return (
                <Fragment key={`${row.label}-${i}`}>
                  {showSection(lockedRows, i, freeRows[freeRows.length - 1]) && (
                    <h2 className="px-1 pt-3 text-xs font-bold text-[var(--text-primary)]">
                      {row.section}
                    </h2>
                  )}
                  <section
                    aria-labelledby={`compare-locked-row-${i}`}
                    className={`rounded-[var(--radius)] border border-[var(--border)] p-4 ${
                      isDifferent ? 'bg-[var(--primary-glow)]' : 'bg-[var(--surface)]'
                    }`}
                  >
                    <h3
                      id={`compare-locked-row-${i}`}
                      className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      {rowHeading(row, isDifferent)}
                    </h3>
                    {row.fullRow ? (
                      <div className="mt-3">{row.fullRow}</div>
                    ) : (
                      <ul className="mt-3 divide-y divide-[var(--border)]">
                        {projects.map((p) => renderMobileRowItem(row, p))}
                      </ul>
                    )}
                  </section>
                </Fragment>
              )
            })}
          </div>
        </GuestGate>
      )}
    </div>
  )
}
