'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Project, UnitConfig } from '@/types/project'
import { UserIntent } from '@/types/user'
import { evaluateProjectFit } from '@/lib/fit-checks'
import MatchBreakdown from '@/components/property/MatchBreakdown'
import { storage, STORAGE_KEYS } from '@/lib/storage'

interface WhyThisFitsYouProps {
  project: Project
  matchedUnit?: UnitConfig
  variant: 'card' | 'detail'
  /** Hide the internal heading when a parent section already renders one. */
  hideTitle?: boolean
  /** Optional pre-loaded buyer intent to avoid a blank first frame on mount. */
  userIntent?: UserIntent | null
}

export default function WhyThisFitsYou({
  project,
  variant,
  hideTitle = false,
  userIntent,
}: WhyThisFitsYouProps) {
  const [storedIntent, setStoredIntent] = useState<UserIntent | null>(null)

  useEffect(() => {
    if (userIntent !== undefined) return
    const savedIntent = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null)
    if (savedIntent) {
      void Promise.resolve().then(() => setStoredIntent(savedIntent))
    }
  }, [userIntent])

  const intent = userIntent !== undefined ? userIntent : storedIntent
  const summary = evaluateProjectFit(project, intent)

  if (variant === 'card') {
    if (!summary.hasBrief) {
      return (
        <Link
          href="/brief"
          className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
        >
          Set your brief to check fit
        </Link>
      )
    }
    const firstFit = summary.cardChecks[0]
    if (!firstFit) return null
    return <p className="text-xs font-medium text-[var(--text-secondary)]">{firstFit.text}</p>
  }

  return (
    <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
      {!hideTitle && (
        <h3
          className="text-lg font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          How this fits your brief
        </h3>
      )}
      <MatchBreakdown fitSummary={summary} />
    </div>
  )
}
