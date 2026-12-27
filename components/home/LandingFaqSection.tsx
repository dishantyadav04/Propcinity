import { ChevronDown } from 'lucide-react'
import { LANDING_FAQS } from './journey-data'

export default function LandingFaqSection() {
  return (
    <section
      aria-labelledby="landing-faq-heading"
      className="border-b border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <h2
              id="landing-faq-heading"
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Common questions
            </h2>
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              Direct answers on cost, advisors, home loans, booking, and possession.
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-8">
            {LANDING_FAQS.map((item) => (
              <details key={item.topic} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-base font-bold text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--primary-strong)]">
                  <span>{item.question}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="max-w-[65ch] pb-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.answer}
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
