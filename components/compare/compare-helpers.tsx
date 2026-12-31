'use client'

import type React from 'react'
import Image from 'next/image'
import { CheckCircle2, XCircle } from 'lucide-react'
import type { ManualNearbyLocation, Project, UnitConfig } from '@/types/project'
import type { FundingVerdict, RiskLevel } from '@/lib/finance-engine'
import { parseDistanceM } from '@/lib/distance'

export type Row = {
  label: string
  render: (p: Project) => React.ReactNode
  /** Optional single full-width cell rendered across all project columns (e.g. profile prompt). */
  fullRow?: React.ReactNode
  /** Comparable value used to flag rows where projects differ. Return null when there is no data. */
  key?: (p: Project) => string | number | null
  /** Section this row belongs to. A header row is drawn when the section changes. */
  section?: string
  /** Hide the row entirely when `key` is null for every compared project. */
  optional?: boolean
  /** Mark the lowest ('min') or highest ('max') numeric `key` as "Best". */
  best?: 'min' | 'max'
  /** Set false to use `key` only for the empty check (never show "Differs"). */
  diff?: boolean
  /** Default text color of the value, so the "best" highlight can override it. */
  tone?: 'primary' | 'muted'
}

export const section = (title: string, list: Row[]): Row[] =>
  list.map((r) => ({ ...r, section: title }))

export function ProjectAvatar({ project, size }: { project: Project; size: number }) {
  const src = project.images?.[0]
  return (
    <span
      className="relative block shrink-0 overflow-hidden rounded-[var(--radius-xs)] bg-[var(--primary-light)]"
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={`${size}px`}
          draggable={false}
          className="object-cover"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-base font-bold text-[var(--primary-strong)]">
          {project.name.charAt(0)}
        </span>
      )}
    </span>
  )
}

export const muted = (text: string) => (
  <span className="text-xs text-[var(--text-muted)]">{text}</span>
)

export const yes = (text = 'Yes') => (
  <span className="inline-flex items-center gap-1 text-xs text-[var(--success)]">
    <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> {text}
  </span>
)

export const no = (text = 'No') => (
  <span className="inline-flex items-center gap-1 text-xs text-[var(--danger)]">
    <XCircle className="w-4 h-4" aria-hidden="true" /> {text}
  </span>
)

export const unitsOf = (p: Project): UnitConfig[] => p.unitConfigs ?? []

export function minMax(nums: number[]): [number, number] | null {
  const clean = nums.filter((n) => Number.isFinite(n) && n > 0)
  return clean.length ? [Math.min(...clean), Math.max(...clean)] : null
}

export function monthYear(value?: string | null): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}

export const avgPricePerSqft = (p: Project): number | null => {
  const vals = unitsOf(p)
    .map((u) => (u.pricePerSqFt > 0 ? u.pricePerSqFt : u.area > 0 ? u.price / u.area : 0))
    .filter((v) => v > 0)
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null
}

// Same defaults as the cost panel on the project page: RBI LTV tiers, 8.5%, 20 years.
export const EMI_RATE = 8.5
export const EMI_MONTHS = 240

export const CONSTRUCTION_STATUS_LABELS: Record<string, string> = {
  pre_launch: 'Pre-launch',
  new_launch: 'New launch',
  under_construction: 'Under construction',
  ready_to_move: 'Ready to move',
}

export function nearest(p: Project, category: ManualNearbyLocation['category']) {
  let best: { name: string; distance: string; meters: number } | null = null
  for (const loc of p.nearbyLocations ?? []) {
    if (loc.category !== category) continue
    const meters = parseDistanceM(loc.distance)
    if (meters === null) continue
    if (!best || meters < best.meters) best = { name: loc.name, distance: loc.distance, meters }
  }
  return best
}

export const NEARBY_ROWS: { category: ManualNearbyLocation['category']; label: string }[] = [
  { category: 'metro', label: 'Nearest Metro' },
  { category: 'school', label: 'Nearest School' },
  { category: 'hospital', label: 'Nearest Hospital' },
  { category: 'mall', label: 'Nearest Mall' },
  { category: 'it_park', label: 'Nearest IT Park' },
  { category: 'supermarket', label: 'Nearest Supermarket' },
]

export const VERDICT_BADGE_TONE: Record<FundingVerdict, string> = {
  ready: 'border-green-200 bg-green-50 text-green-800',
  tight: 'border-amber-200 bg-amber-50 text-amber-800',
  short: 'border-red-200 bg-red-50 text-red-800',
  not_eligible: 'border-red-200 bg-red-50 text-red-800',
}

export const RISK_BADGE_TONE: Record<RiskLevel, string> = {
  clear: 'border-green-200 bg-green-50 text-green-800',
  caution: 'border-amber-200 bg-amber-50 text-amber-800',
  blocked: 'border-red-200 bg-red-50 text-red-800',
  unknown: 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]',
}

export const triState = (value: boolean | undefined) =>
  value === undefined ? null : Number(value)
