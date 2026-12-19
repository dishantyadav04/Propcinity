import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, BookOpen } from 'lucide-react'
import { canonicalUrl } from '@/lib/seo'
import { getPublishedBlogs } from '@/services/blogs'
import { isLoanGuideBlog } from '@/lib/loans-helpers'
import LoanAdvisorCta from '@/components/loans/LoanAdvisorCta'

export const revalidate = 600

export const metadata: Metadata = {
  title: 'Home Loan Guides & Education | Propcinity Loans',
  description:
    'Plain-English guides on home loan eligibility, pre-EMI vs full EMI, RERA checks, and prepayment decisions for Indian homebuyers.',
  alternates: {
    canonical: canonicalUrl('/loans/guides'),
  },
}

const EDITORIAL_TOPICS = [
  {
    title: 'Pre-EMI vs full EMI during construction',
    summary:
      'How bank disbursements follow construction milestones, how interest-only pre-EMI adds to carrying cost alongside rent, and when full EMI starts.',
  },
  {
    title: 'What RERA status means for your home loan',
    summary:
      'Why banks check MahaRERA registration, expiry dates, commencement and occupancy certificates, and project litigation before sanctioning funds.',
  },
  {
    title: 'How banks decide home loan eligibility',
    summary:
      'The interplay between RBI LTV tiers, FOIR limits by CIBIL score band, existing EMIs, co-applicant income, and age at loan maturity.',
  },
  {
    title: 'Prepay your home loan or invest the surplus?',
    summary:
      'Understanding how early-year prepayments reduce total interest and shorten loan tenure versus keeping liquidity for furnishing and emergencies.',
  },
] as const

export default async function LoanGuidesPage() {
  const { blogs } = await getPublishedBlogs(1, 50)
  const loanGuides = blogs.filter(isLoanGuideBlog)

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2">
        <p className="text-xs font-black uppercase tracking-widest text-[var(--primary)]">
          Loan Education
        </p>
        <h1
          className="text-2xl font-black tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Home loan guides for buyers
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          Clear explanations of home-loan rules, under-construction disbursements, and RERA checks so you can negotiate with confidence.
        </p>
      </header>

      {loanGuides.length > 0 ? (
        <section aria-label="Published home loan guides" className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {loanGuides.map((blog) => (
            <Link
              key={blog.id}
              href={`/blogs/${blog.slug}`}
              className="group flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-white p-5 transition-colors hover:border-[var(--primary)]/50"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                  {blog.category && (
                    <span className="rounded-full bg-[var(--primary-light)] px-2.5 py-0.5 font-bold text-[var(--primary-strong)]">
                      {blog.category}
                    </span>
                  )}
                  {blog.readingTimeMinutes && <span>{blog.readingTimeMinutes} min read</span>}
                </div>
                <h2
                  className="text-base font-black text-[var(--text-primary)] group-hover:text-[var(--primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {blog.title}
                </h2>
                {blog.excerpt && (
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-3">
                    {blog.excerpt}
                  </p>
                )}
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)]">
                Read article
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
            <BookOpen className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <span>Upcoming editorial guides</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {EDITORIAL_TOPICS.map((topic) => (
              <article
                key={topic.title}
                className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-white p-5"
              >
                <span className="inline-block rounded-full bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                  In editorial review
                </span>
                <h2 className="text-base font-black text-[var(--text-primary)]">{topic.title}</h2>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{topic.summary}</p>
              </article>
            ))}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Looking for broader homebuying articles?{' '}
            <Link href="/blogs" className="font-bold text-[var(--primary)] hover:underline">
              Browse all Propcinity blogs
            </Link>
            .
          </p>
        </section>
      )}

      <LoanAdvisorCta
        triggerSource="loans_guides"
        heading="Have a specific question about your home loan?"
      />
    </div>
  )
}
