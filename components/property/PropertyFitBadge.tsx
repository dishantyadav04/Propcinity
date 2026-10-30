'use client'

import { useState } from 'react'
import { Target, ChevronDown, ChevronUp, MapPin, IndianRupee, Home, Clock, Building2, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { WeightedMatchBreakdown } from '@/lib/match-score'

interface PropertyFitBadgeProps {
  score: number
  breakdown?: WeightedMatchBreakdown | null
}

const CRITERIA_ICONS: Record<string, typeof Target> = {
  location: MapPin,
  budget: IndianRupee,
  bhk: Home,
  timeline: Clock,
  propertyType: Building2,
  preferences: Star,
}

export default function PropertyFitBadge({ score, breakdown }: PropertyFitBadgeProps) {
  const [expanded, setExpanded] = useState(false)

  const colorClass =
    score >= 80 ? "bg-[var(--success)]/10 text-[var(--success)] border-[var(--success)]/20" :
    score >= 60 ? "bg-[var(--warning)]/10 text-[var(--warning)] border-[var(--warning)]/20" :
    "bg-[var(--surface-raised)] text-[var(--text-muted)] border-[var(--border)]"

  return (
    <div className="relative">
      <button
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (breakdown) setExpanded(!expanded)
        }}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border backdrop-blur-md transition-all",
          colorClass,
          breakdown && "cursor-pointer hover:opacity-80"
        )}
      >
        <Target className="w-3 h-3" />
        <span>{score}% match</span>
        {breakdown && (
          expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
        )}
      </button>

      {expanded && breakdown && (
        <div
          className="absolute top-full left-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-[var(--border)] p-4 z-50"
          onClick={(e) => e.preventDefault()}
        >
          <p className="text-xs font-bold text-[var(--text-primary)] mb-3">Score Breakdown</p>
          <div className="space-y-2">
            {Object.entries(breakdown.criteria).map(([key, detail]) => {
              const Icon = CRITERIA_ICONS[key] || Target
              const barColor = detail.score >= 70 ? 'bg-[var(--success)]' : detail.score >= 40 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'
              return (
                <div key={key}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <Icon className="w-3 h-3 text-[var(--text-muted)]" />
                      <span className="text-[11px] text-[var(--text-secondary)]">{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                    </div>
                    <span className="text-[11px] font-bold text-[var(--text-primary)]">
                      {detail.contribution.toFixed(1)}%
                      <span className="text-[var(--text-muted)] font-normal"> ({detail.weight}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-[var(--surface-raised)] rounded-full overflow-hidden">
                    <div
                      className={cn("h-full rounded-full transition-all", barColor)}
                      style={{ width: `${Math.min(100, detail.score)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          {breakdown.qualityMultiplier > 1 && (
            <div className="mt-3 pt-2 border-t border-[var(--border)]">
              <p className="text-[10px] text-[var(--success)] font-bold">
                +{((breakdown.qualityMultiplier - 1) * 100).toFixed(0)}% quality bonus (RERA/litigation)
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
