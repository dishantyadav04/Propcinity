'use client'

import Link from 'next/link'
import { JOURNEY_STAGES } from './journey-data'

interface FourStagesSectionProps {
  onTalkToAdvisor: () => void
}

export default function FourStagesSection({ onTalkToAdvisor }: FourStagesSectionProps) {
  return (
    <section
      aria-labelledby="four-stages-heading"
      className="border-b border-[var(--border)] bg-[var(--background)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-8 md:flex-row md:items-end">
          <h2
            id="four-stages-heading"
            className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Four stages, one thread
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Self-serve tools for shortlisting and loan planning, backed by human advisor support through booking and possession.
          </p>
        </div>

        <ol className="divide-y divide-[var(--border)]">
          {JOURNEY_STAGES.map((stage) => (
            <li
              key={stage.id}
              className="grid grid-cols-1 gap-6 py-8 lg:grid-cols-12 lg:gap-8"
            >
              <div className="space-y-2 lg:col-span-3">
                <span className="font-mono text-xs font-semibold text-[var(--primary-strong)]">
                  Stage {stage.floorNumber} ({stage.floorLabel})
                </span>
                <h3
                  className="text-2xl font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {stage.title}
                </h3>
                <div className="pt-1">
                  {stage.opensAdvisor ? (
                    <button
                      type="button"
                      onClick={onTalkToAdvisor}
                      className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
                    >
                      {stage.actionLabel}
                    </button>
                  ) : (
                    <Link
                      href={stage.actionHref ?? '/explore'}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--primary-hover)]"
                    >
                      {stage.actionLabel}
                    </Link>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:col-span-9">
                <div className="space-y-1.5">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">What you do</dt>
                  <dd className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {stage.whatYouDo}
                  </dd>
                </div>
                <div className="space-y-1.5">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">What your advisor does</dt>
                  <dd className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {stage.whatAdvisorDoes}
                  </dd>
                </div>
                <div className="space-y-1.5">
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">What you have at the end</dt>
                  <dd className="text-sm leading-relaxed text-[var(--text-primary)]">
                    {stage.whatYouHave}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
