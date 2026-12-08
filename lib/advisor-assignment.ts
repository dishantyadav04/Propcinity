import type { AdvisorProfile } from '@/types/advisor'

export interface CaseForAssignment {
  city: string | null
  language: string | null
  budget_max: number | null
  property_type: 'flat' | 'house' | 'land' | null
  payment_mode: 'loan' | 'cash' | null
}

export interface AdvisorCandidate
  extends Pick<
    AdvisorProfile,
    | 'id'
    | 'cities'
    | 'languages'
    | 'specialisations'
    | 'budget_min'
    | 'budget_max'
    | 'max_active_cases'
    | 'is_active'
    | 'onboarded_at'
  > {
  open_cases: number
}

export interface RankedAdvisor {
  advisorId: string
  score: number
  reasons: string[]
}

/** Pure function: returns eligible advisors best-first. Commission is never an input. */
export function rankAdvisors(
  c: CaseForAssignment,
  advisors: AdvisorCandidate[],
): RankedAdvisor[] {
  const out: RankedAdvisor[] = []
  for (const a of advisors) {
    if (!a.is_active || !a.onboarded_at) continue
    if (a.open_cases >= a.max_active_cases) continue
    if (
      c.city &&
      a.cities.length &&
      !a.cities.some((x) => x.toLowerCase() === c.city!.toLowerCase())
    ) {
      continue
    }
    if (c.budget_max != null && a.budget_min != null && c.budget_max < a.budget_min) continue
    if (c.budget_max != null && a.budget_max != null && c.budget_max > a.budget_max) continue

    const reasons: string[] = []
    let score = 0
    if (c.language && a.languages.some((l) => l.toLowerCase() === c.language!.toLowerCase())) {
      score += 30
      reasons.push('Speaks buyer language')
    }
    if (c.property_type && a.specialisations.includes(c.property_type)) {
      score += 20
      reasons.push(`Specialises in ${c.property_type}`)
    }
    if (c.payment_mode && a.specialisations.includes(c.payment_mode)) {
      score += 10
      reasons.push(`Handles ${c.payment_mode} buyers`)
    }
    const loadFactor = 1 - a.open_cases / Math.max(1, a.max_active_cases)
    score += Math.round(loadFactor * 40)
    reasons.push(`${a.open_cases}/${a.max_active_cases} active cases`)
    out.push({ advisorId: a.id, score, reasons })
  }
  return out.sort((x, y) => y.score - x.score)
}
