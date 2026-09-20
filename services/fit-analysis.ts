import { Project, UnitConfig } from '@/types/project'
import { UserIntent } from '@/types/user'
import { getWeightedMatchDetails, WeightedMatchBreakdown } from '@/lib/match-score'

export interface FitReason {
  icon: string
  text: string
  strength: 'strong' | 'moderate' | 'weak'
}

export interface FitAnalysis {
  score: number
  headline: string
  reasons: FitReason[]
}

export function generateFitReasons(
  project: Project,
  matchedUnit: UnitConfig | null,
  intent: UserIntent
): FitAnalysis {
  const reasons: FitReason[] = []

  const budgetMax = intent?.budget?.isOpenMax ? Infinity : (intent?.budget?.max || 0);

  if (matchedUnit && budgetMax > 0) {
    if (matchedUnit.price <= budgetMax * 0.9) {
      reasons.push({ icon: 'IndianRupee', text: 'Comfortably within your budget', strength: 'strong' })
    } else if (matchedUnit.price <= budgetMax) {
      reasons.push({ icon: 'IndianRupee', text: 'Within your stated budget', strength: 'moderate' })
    } else if (budgetMax !== Infinity && matchedUnit.price <= budgetMax * 1.1) {
      reasons.push({ icon: 'IndianRupee', text: 'Slightly above budget but strong value', strength: 'weak' })
    }
  }

  if (isLocationMatch(project, intent)) {
    reasons.push({ icon: 'MapPin', text: 'Located in your preferred area', strength: 'strong' })
  }

  if (project.constructionStatus === 'ready_to_move') {
    reasons.push({ icon: 'Home', text: 'Ready to move - zero waiting time', strength: 'strong' })
  } else if ((project.constructionPercent || 0) > 70) {
    reasons.push({ icon: 'Building', text: 'Advanced construction stage', strength: 'strong' })
  }

  if (project.reraStatus === 'registered') {
    reasons.push({ icon: 'BadgeCheck', text: 'RERA registered - legally protected', strength: 'moderate' })
  }

  if (matchedUnit && Array.isArray(intent?.propertyType) && intent.propertyType.some(t => matchedUnit.type.includes(t))) {
    reasons.push({ icon: 'Home', text: `Matches your property type preference`, strength: 'strong' })
  }

  const scoreMap: Record<FitReason['strength'], number> = { strong: 25, moderate: 15, weak: 5 }
  const score = Math.min(100, reasons.reduce((sum, reason) => sum + scoreMap[reason.strength], 0))

  const strongReasons = reasons.filter((reason) => reason.strength === 'strong')
  const rawHeadline = strongReasons.length >= 2
    ? `${strongReasons[0].text.toLowerCase()}, ${strongReasons[1].text.toLowerCase()}.`
    : strongReasons[0]?.text || 'Good match for your requirements.'

  return {
    score,
    headline: rawHeadline.charAt(0).toUpperCase() + rawHeadline.slice(1),
    reasons,
  }
}

export function isLocationMatch(project: Project, intent: UserIntent): boolean {
  return intent.subLocations?.some(
    (loc: string) => project.location.toLowerCase().includes(loc.toLowerCase())
      || loc.toLowerCase().includes(project.location.toLowerCase())
  ) ?? false;
}

export function generateWeightedFitReasons(
  project: Project,
  intent: UserIntent
): { score: number; breakdown: WeightedMatchBreakdown; reasons: FitReason[] } {
  const breakdown = getWeightedMatchDetails(project, intent)
  const reasons: FitReason[] = []

  // Convert weighted criteria into human-readable reasons
  const criteriaLabels: Record<string, string> = {
    location: 'Location',
    budget: 'Budget',
    bhk: 'BHK/Size',
    timeline: 'Timeline',
    propertyType: 'Property Type',
    preferences: 'Amenities',
  }

  for (const [key, detail] of Object.entries(breakdown.criteria)) {
    if (detail.score >= 80) {
      reasons.push({
        icon: key === 'budget' ? 'IndianRupee' : key === 'location' ? 'MapPin' : 'Check',
        text: detail.reason,
        strength: 'strong',
      })
    } else if (detail.score >= 50) {
      reasons.push({
        icon: 'Check',
        text: detail.reason,
        strength: 'moderate',
      })
    } else if (detail.score < 30 && detail.weight > 15) {
      reasons.push({
        icon: 'AlertTriangle',
        text: detail.reason,
        strength: 'weak',
      })
    }
  }

  return {
    score: breakdown.totalScore,
    breakdown,
    reasons,
  }
}
