import Link from 'next/link'
import Avatar from '@/components/ui/Avatar'
import Card from '@/components/ui/Card'
import Chip from '@/components/ui/Chip'
import { STAFF_ROLE_LABELS, type PublicAdvisor } from '@/lib/mock-advisors'

export interface AdvisorCardProps {
  advisor: PublicAdvisor
  ctaLabel?: string
  ctaHref?: string
  compact?: boolean
}

export function AdvisorCard({
  advisor,
  ctaLabel,
  ctaHref = '/start',
  compact = false,
}: AdvisorCardProps) {
  const firstName = advisor.name.replace(/^Adv\.\s*/i, '').split(' ')[0] || advisor.name
  const buttonText = ctaLabel ?? `Talk to ${firstName}`

  return (
    <Card className="flex h-full flex-col justify-between gap-5" padding={compact ? 'sm' : 'md'}>
      <div className="space-y-4">
        <div className="flex items-center gap-3.5">
          <Avatar name={advisor.name} src={advisor.photo_url} size={compact ? 'sm' : 'md'} />
          <div className="min-w-0">
            <h3
              className="truncate text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {advisor.name}
            </h3>
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              {STAFF_ROLE_LABELS[advisor.staff_role]}
            </p>
          </div>
        </div>

        {!compact && advisor.bio && (
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {advisor.bio}
          </p>
        )}

        <div className="space-y-2">
          {advisor.languages.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {advisor.languages.map((lang) => (
                <Chip key={lang} tone="neutral">
                  {lang}
                </Chip>
              ))}
            </div>
          )}
          {advisor.cities.length > 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              Covers: {advisor.cities.join(', ')}
              {advisor.specialisations.length > 0
                ? ` · ${advisor.specialisations.join(', ')}`
                : ''}
            </p>
          )}
        </div>
      </div>

      <Link
        href={ctaHref}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary-light)] hover:text-[var(--primary)]"
      >
        {buttonText}
      </Link>
    </Card>
  )
}

export default AdvisorCard
