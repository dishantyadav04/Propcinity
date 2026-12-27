import { CheckCircle2, ShieldAlert } from 'lucide-react'

const HOW_ADVISOR_HELPS = [
  'Assigned only when you request a callback or submit an enquiry, so you browse privately until you are ready.',
  'Coordinates site visits, compares developer cost sheets line by line, and checks MahaRERA registration details with you.',
  'Walks you through home loan eligibility, bank APR comparisons, and sanction document readiness.',
  'Negotiates directly with the developer at booking and remains your contact for follow-ups through possession.',
]

const WHAT_ADVISOR_WILL_NOT_DO = [
  'Share your phone number with builders, brokers, or lenders without your explicit consent.',
  'Charge you a brokerage, consultation fee, or hidden processing fee at any stage.',
  'Push a higher-commission project ahead of apartments that actually fit your brief.',
  'Guarantee loan sanction or claim online booking where developer paperwork is required in person.',
]

export default function YourAdvisorSection() {
  return (
    <section
      aria-labelledby="your-advisor-heading"
      className="border-b border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-4 lg:col-span-4">
            <h2
              id="your-advisor-heading"
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              One advisor, assigned when you ask
            </h2>
            <p className="text-base leading-relaxed text-[var(--text-secondary)]">
              You never get handed off between call centres. One dedicated advisor stays with your file from your first site visit to key handover.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:col-span-8">
            <div className="space-y-4 border-t border-[var(--border)] pt-5">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                How your advisor helps
              </h3>
              <ul className="space-y-3.5">
                {HOW_ADVISOR_HELPS.map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-4 border-t border-[var(--border)] pt-5">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                What your advisor will not do
              </h3>
              <ul className="space-y-3.5">
                {WHAT_ADVISOR_WILL_NOT_DO.map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
