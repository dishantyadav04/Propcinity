import type React from 'react'
import { Building2, IndianRupee, Layers, LayoutGrid, MapPin } from 'lucide-react'
import type { ProjectTabId } from '@/lib/project-tabs'

export interface ProjectTabDef {
  id: ProjectTabId
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}

export const ALL_TABS: ProjectTabDef[] = [
  { id: 'overview', label: 'Overview & Fit', icon: LayoutGrid },
  { id: 'pricing', label: 'Pricing', icon: IndianRupee },
  { id: 'floor-plans', label: 'Plans & Amenities', icon: Layers },
  { id: 'location', label: 'Location', icon: MapPin },
  { id: 'builder', label: 'Legal & Builder', icon: Building2 },
]

export const TAB_ACTIVE_CLASS =
  'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'

export const TAB_INACTIVE_CLASS =
  'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'

export function constructionLabel(status: string, percent: number | null): string {
  if (status === 'ready_to_move') return 'Ready to Move'
  if (status === 'pre_launch') return 'Pre Launch'
  if (status === 'new_launch') return 'New Launch (3+ yrs)'
  return typeof percent === 'number' ? `Under Construction (${percent}%)` : 'Under Construction'
}

export function formatReraStatus(status?: string | null): string {
  return status ? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Not provided'
}

export function possessionLabel(possessionDate: string | null | undefined): string {
  if (!possessionDate) return 'Not provided'
  const now = new Date()
  const d = new Date(possessionDate)
  if (Number.isNaN(d.getTime())) return 'Not provided'
  const months = Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30))
  if (months <= 0) return 'Ready to Move'
  if (months <= 12) return 'Within 1 Year'
  if (months <= 24) return '1-2 Years'
  if (months <= 60) return '3-5 Years'
  return '5+ Years'
}
