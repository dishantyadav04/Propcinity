'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, Users } from 'lucide-react'

const PILLARS = [
  { label: 'Focus', value: 'Real estate decision intelligence' },
  { label: 'Role', value: 'Channel-partner negotiation' },
  { label: 'Buyer fee', value: 'Zero brokerage to buyers' },
]

const SECTIONS = [
  {
    title: "We're not a listings site. We're your channel partner.",
    paragraphs: [
      'Propcinity is a real estate decision intelligence platform built for one job: helping homebuyers in Pune choose the right property, and then negotiating on their behalf to get it.',
      'Most property portals make money by showing you as many listings as possible and connecting you to multiple brokers who call within minutes. We do the opposite. We ask what you actually need (budget, location, priorities) and use AI to narrow thousands of options down to a curated shortlist with a clear Match % score. Then, as your channel partner, we negotiate directly with the developer on pricing, terms, and unit selection on your behalf.',
    ],
  },
  {
    title: "Why we're free for buyers",
    paragraphs: [
      "Propcinity is compensated by the developer when a transaction is completed through our platform, never by you. We disclose this openly because it's the only honest way to describe how a free-for-buyers service stays in business. Our incentive is to get you into the right property on the best terms we can negotiate, because a buyer who trusts us refers other buyers.",
    ],
  },
  {
    title: 'What Match % actually means',
    paragraphs: [
      "Every property you view carries a Match % score: a calculation based on how closely it fits your stated budget, location, BHK preference, and RERA status. It is not a builder-reliability or project-quality rating; it's a personal fit score, recalculated for every buyer's own criteria.",
    ],
  },
  {
    title: 'RERA verification',
    paragraphs: [
      "We display RERA registration status for projects where available, sourced from MahaRERA's public portal. We recommend every buyer independently verify a project's RERA status on the MahaRERA portal before paying any advance.",
    ],
  },
  {
    title: 'Where we operate',
    paragraphs: [
      'Propcinity currently covers Pune, Maharashtra, with plans to expand to additional cities as our verification and negotiation process scales.',
    ],
  },
  {
    title: 'Get in touch',
    paragraphs: [
      'Questions, partnership inquiries, or feedback: contact us at hello@propcinity.in.',
    ],
  },
]

export default function AboutPage() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Architectural editorial header */}
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <button
            type="button"
            onClick={() => router.back()}
            className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>

          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary-strong)]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Your channel partner in Pune
            </p>
            <h1
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              About Propcinity
            </h1>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
            {PILLARS.map((item) => (
              <div key={item.label} className="bg-[var(--background)] px-4 py-3">
                <dt className="text-xs font-medium text-[var(--text-muted)]">{item.label}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <main className="long-form mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="divide-y divide-[var(--border)]">
          {SECTIONS.map((section) => (
            <section key={section.title} className="space-y-3 py-7 first:pt-0">
              <h2
                className="text-lg font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {section.title}
              </h2>
              <div className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Founder & team card */}
        <section className="mt-8 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)] sm:p-7">
          <p className="text-xs font-semibold text-[var(--text-muted)]">Founder note</p>
          <h2
            className="mt-1 text-lg font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Who we are
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            Propcinity was built by Dishant Yadav, a computer engineer based in Pune, India, who wanted to make real estate decisions smarter, simpler, and more transparent through technology and AI.
          </p>
          <div className="mt-4">
            <a
              href="https://www.linkedin.com/in/dishantyadav04/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              Connect on LinkedIn
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* Editorial footer links */}
        <div className="mt-10 space-y-3 border-t border-[var(--border)] pt-6 text-sm text-[var(--text-muted)]">
          <p>
            Questions? Email{' '}
            <a
              href="mailto:contact@propcinity.in"
              className="font-semibold text-[var(--primary-strong)] hover:underline"
            >
              contact@propcinity.in
            </a>
          </p>
          <nav aria-label="Related pages" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/faq" className="font-medium text-[var(--primary-strong)] hover:underline">
              FAQ
            </Link>
            <Link href="/contact" className="font-medium text-[var(--primary-strong)] hover:underline">
              Contact
            </Link>
            <Link href="/" className="font-medium text-[var(--primary-strong)] hover:underline">
              Back to Propcinity
            </Link>
          </nav>
        </div>
      </main>
    </div>
  )
}
