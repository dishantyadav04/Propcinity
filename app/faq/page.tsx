'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ChevronDown, HelpCircle } from 'lucide-react'

const FAQ_ITEMS = [
  {
    question: 'Is Propcinity really free for buyers?',
    answer: `Yes. Propcinity charges buyers nothing. We are compensated by the developer when a purchase is completed through our platform, fully disclosed in our Terms & Conditions.`,
  },
  {
    question: 'Is Propcinity a broker?',
    answer: `Propcinity operates as a real estate channel partner. We negotiate with developers directly on your behalf for pricing, terms, and unit selection throughout your property search and purchase process.`,
  },
  {
    question: 'How is Propcinity different from sites like 99acres or Housing.com?',
    answer: `Most property portals show hundreds of listings and connect you to multiple brokers immediately. Propcinity curates a shortlist based on your stated preferences, shows a Match % for each property, and negotiates on your behalf as your channel partner instead of leaving you to deal with multiple brokers alone.`,
  },
  {
    question: 'What does "Match %" mean?',
    answer: `Match % is a personal fit score for each property, based on how closely it matches your stated budget, location, BHK preference, property type, and RERA status. It updates based on your own criteria; it is not a rating of builder reliability or project quality.`,
  },
  {
    question: 'Does Propcinity verify RERA registration?',
    answer: `Yes. We display RERA registration numbers for projects where available, sourced from MahaRERA's public portal. We recommend every buyer verify a project's RERA status directly on the MahaRERA portal before paying any advance.`,
  },
  {
    question: 'Which cities does Propcinity cover?',
    answer: `Propcinity currently operates in Pune, Maharashtra, with plans to expand to additional cities.`,
  },
  {
    question: "How does Propcinity's AI assistant work?",
    answer: `Propcinity's AI assistant answers questions about specific properties using RERA data and publicly available project details, in plain language, instead of requiring you to dig through brochures.`,
  },
  {
    question: 'Will Propcinity negotiate the price for me?',
    answer: `Yes. As your channel partner, Propcinity negotiates directly with the developer on pricing, terms, and unit selection on your behalf, at no cost to you.`,
  },
  {
    question: 'How do I contact Propcinity?',
    answer: `Email us at hello@propcinity.in or visit our Contact page.`,
  },
]

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ_ITEMS.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.answer.replace(/\n/g, ' '),
    },
  })),
}

export default function FaqPage() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Editorial header */}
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

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary-strong)]">
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Buyer reference
              </p>
              <h1
                className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Frequently Asked Questions
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                Everything you need to know about Propcinity, Match %, and how we work.
              </p>
            </div>
            <p className="shrink-0 font-mono text-xs font-medium text-[var(--text-muted)]">
              {FAQ_ITEMS.length} answers
            </p>
          </div>
        </div>
      </header>

      <main className="long-form mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6 sm:py-12">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />

        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 transition-colors duration-150 select-none hover:bg-[var(--background)] sm:px-6">
                <h2 className="pr-2 text-sm font-semibold text-[var(--text-primary)] sm:text-[15px]">
                  {item.question}
                </h2>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center text-[var(--text-muted)] transition-transform duration-150 group-open:rotate-180">
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </span>
              </summary>
              <div className="border-t border-[var(--border)] bg-[var(--background)]/50 px-5 py-4 text-sm leading-relaxed text-[var(--text-secondary)] sm:px-6">
                {item.answer}
              </div>
            </details>
          ))}
        </div>

        <div className="space-y-3 border-t border-[var(--border)] pt-6 text-sm text-[var(--text-muted)]">
          <p>
            More questions? Email{' '}
            <a
              href="mailto:hello@propcinity.in"
              className="font-semibold text-[var(--primary-strong)] hover:underline"
            >
              hello@propcinity.in
            </a>
          </p>
          <nav aria-label="Related pages" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/about" className="font-medium text-[var(--primary-strong)] hover:underline">
              About Propcinity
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
