import type { Project } from '@/types/project'
import type { FormSection } from '@/components/admin/ProjectFormSectionNav'

export const FORM_SECTIONS: FormSection[] = [
  { id: 'basic-info', label: 'Basic Info' },
  { id: 'media', label: 'Media' },
  { id: 'unit-layout', label: 'Units & Layout' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'rera', label: 'RERA' },
  { id: 'legal', label: 'Legal' },
  { id: 'pros-cons', label: 'Pros & Cons' },
  { id: 'amenities-nearby', label: 'Amenities & Nearby' },
]

export type LocalProjectDraft = {
  savedAt: string
  project: Partial<Project>
  selectedBuilderId: string
  locationSearch: string
  landParcelInput: string
  latInput: string
  lngInput: string
  selectedCityId: string
}

export function readLocalDraft(key: string): LocalProjectDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LocalProjectDraft>
    if (!parsed || typeof parsed !== 'object' || !parsed.project) return null
    if (typeof parsed.project !== 'object' || Array.isArray(parsed.project)) return null
    return {
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      project: parsed.project,
      selectedBuilderId: parsed.selectedBuilderId ?? '',
      locationSearch: parsed.locationSearch ?? '',
      landParcelInput: parsed.landParcelInput ?? '',
      latInput: parsed.latInput ?? '',
      lngInput: parsed.lngInput ?? '',
      selectedCityId: parsed.selectedCityId ?? '',
    }
  } catch {
    return null
  }
}
