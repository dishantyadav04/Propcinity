'use client'

import Link from 'next/link'

interface StartWhereYouAreProps {
  onTalkToAdvisor: () => void
}

interface EntryPath {
  id: string
  situation: string
  detail: string
  actionLabel: string
  href?: string
  opensAdvisor?: boolean
}

const ENTRY_PATHS: EntryPath[] = [
  {
    id: 'looking',
    situation: 'Still looking for the right apartment',
    detail: 'Set your brief and compare Pune projects on budget, preferred area, BHK availability, possession date, and MahaRERA status.',
    actionLabel: 'Explore projects',
    href: '/explore',
  },
  {
    id: 'loan',
    situation: 'Need to plan a home loan',
    detail: 'Estimate affordability, calculate EMI, and review bank offers sorted by lowest APR without affecting your credit score.',
    actionLabel: 'Check home loans',
    href: '/loans',
  },
  {
    id: 'book',
    situation: 'Ready to book a shortlisted unit',
    detail: 'Speak with a Propcinity advisor to review the builder cost sheet, negotiate pricing, and verify MahaRERA details before paying a token.',
    actionLabel: 'Talk to an advisor',
    opensAdvisor: true,
  },
  {
    id: 'possession',
    situation: 'Waiting for possession or handover',
    detail: 'Request an advisor call for support with developer demand queries, disbursement coordination, and possession inspection steps.',
    actionLabel: 'Request advisor callback',
    opensAdvisor: true,
  },
]

export default function StartWhereYouAre({ onTalkToAdvisor }: StartWhereYouAreProps) {
  return (
    <section
      aria-labelledby="start-where-heading"
      className="border-b border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-2xl space-y-3">
          <h2
            id="start-where-heading"
            className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Start where you are
          </h2>
          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            Jump straight into the tool or advisor support that matches your current stage in Pune.
          </p>
        </div>

        <ul className="mt-10 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {ENTRY_PATHS.map((item) => (
            <li
              key={item.id}
              className="grid grid-cols-1 gap-3 py-6 md:grid-cols-12 md:items-center md:gap-6"
            >
              <div className="md:col-span-4">
                <h3
                  className="text-lg font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {item.situation}
                </h3>
              </div>
              <p className="max-w-[60ch] text-sm leading-relaxed text-[var(--text-secondary)] md:col-span-5">
                {item.detail}
              </p>
              <div className="md:col-span-3 md:text-right">
                {item.opensAdvisor ? (
                  <button
                    type="button"
                    onClick={onTalkToAdvisor}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                  >
                    {item.actionLabel}
                  </button>
                ) : (
                  <Link
                    href={item.href ?? '/explore'}
                    className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                  >
                    {item.actionLabel}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
