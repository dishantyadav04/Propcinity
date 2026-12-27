import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronDown, HelpCircle } from 'lucide-react'
import { canonicalUrl, serializeJsonLd } from '@/lib/seo'
import { getSiteSettings } from '@/services/site-settings'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Frequently Asked Questions | Propcinity',
  description: 'Answers about Propcinity, zero buyer brokerage, advisors, loans, booking, possession, and RERA verification.',
  alternates: { canonical: canonicalUrl('/faq') },
}

export default async function FaqPage() {
  const settings = await getSiteSettings()
  const faqs = settings.generalFaqs

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer.replace(/\n/g, ' '),
      },
    })),
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }}
      />
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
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
              Straight answers on how Propcinity works, how we get paid, and how RERA and loan numbers are calculated.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 pb-20 sm:px-6 sm:py-12">
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          {faqs.map((item) => (
            <details key={item.question} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--background)]">
                <span>{item.question}</span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-5 pb-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.answer}
              </div>
            </details>
          ))}
        </div>

        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--text-secondary)]">
          Still have a question?{' '}
          <Link href="/contact" className="font-semibold text-[var(--primary-strong)] hover:underline">
            Contact our team
          </Link>
          {settings.contact.generalEmail && (
            <>
              {' '}
              or email{' '}
              <a
                href={`mailto:${settings.contact.generalEmail}`}
                className="font-semibold text-[var(--primary-strong)] hover:underline"
              >
                {settings.contact.generalEmail}
              </a>
              .
            </>
          )}
        </div>
      </main>
    </div>
  )
}
