import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, BookOpen, Calculator, CheckCircle2, Scale, ShieldCheck, Wallet } from 'lucide-react'
import { canonicalUrl } from '@/lib/seo'
import { getPublishedBlogs } from '@/services/blogs'
import { isLoanGuideBlog } from '@/lib/loans-helpers'
import LoanAdvisorCta from '@/components/loans/LoanAdvisorCta'

export const revalidate = 600

export const metadata: Metadata = {
  title: 'Home Loans & Affordability Tools | Propcinity',
  description:
    'Check what home you can afford, calculate EMI and prepayments, compare indicative bank rates, and read RERA-aware home-loan guides.',
  alternates: {
    canonical: canonicalUrl('/loans'),
  },
}

const TOOLS = [
  {
    href: '/loans/affordability',
    title: 'Affordability Calculator',
    description:
      'Enter your income, existing EMIs, age, and savings to see the home budget and loan amount you can comfortably support.',
    cta: 'Check affordability',
    icon: Wallet,
  },
  {
    href: '/loans/emi-calculator',
    title: 'EMI & Prepayment Calculator',
    description:
      'Estimate monthly EMIs, total interest, yearly amortisation, and how much time and interest extra prepayments can save.',
    cta: 'Calculate EMI',
    icon: Calculator,
  },
  {
    href: '/loans/compare',
    title: 'Compare Bank Rates',
    description:
      'Compare indicative home-loan rates, processing fees, and holding-period cost across banks using your CIBIL band and employment type.',
    cta: 'Compare banks',
    icon: Scale,
  },
] as const

const HOW_IT_WORKS = [
  {
    title: 'LTV and income work together',
    body: 'Banks cap a home loan at the lower of the RBI loan-to-value tier for the property price and what your monthly income supports after existing EMIs.',
  },
  {
    title: 'Upfront cash is more than down payment',
    body: 'Stamp duty, registration, GST on under-construction homes, and upfront maintenance must come from your savings, not the loan.',
  },
  {
    title: 'RERA and legal status affect bank funding',
    body: 'Unregistered or expired RERA projects, missing certificates, or litigation can delay or block loan sanctions even when your income qualifies.',
  },
] as const

export default async function LoansHubPage() {
  const { blogs } = await getPublishedBlogs(1, 24)
  const guides = blogs.filter(isLoanGuideBlog).slice(0, 3)

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero */}
      <header className="space-y-3">
        <p className="text-xs font-black uppercase tracking-widest text-[var(--primary)]">
          Propcinity Finance
        </p>
        <h1
          className="max-w-2xl text-2xl font-black tracking-tight text-[var(--text-primary)] sm:text-4xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Plan your home loan with clear numbers, not guesswork
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
          Your financial profile stays on your device and syncs across these calculators, project Finance tabs, and your Compare table.
        </p>
      </header>

      {/* Three tool cards */}
      <section aria-labelledby="loans-tools-heading" className="space-y-4">
        <h2
          id="loans-tools-heading"
          className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]"
        >
          Planning tools
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {TOOLS.map((tool) => {
            const Icon = tool.icon
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="group flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-white p-5 transition-colors hover:border-[var(--primary)]/50"
              >
                <div className="space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-light)] text-[var(--primary-strong)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3
                    className="text-base font-black text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {tool.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {tool.description}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)] group-hover:underline">
                  {tool.cta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="loans-how-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
          <h2
            id="loans-how-heading"
            className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]"
          >
            How home-loan eligibility works
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.title}
              className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <p className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <span>{item.title}</span>
              </p>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Latest guides */}
      <section aria-labelledby="loans-guides-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <h2
              id="loans-guides-heading"
              className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]"
            >
              Home-loan guides
            </h2>
          </div>
          <Link href="/loans/guides" className="text-xs font-bold text-[var(--primary)] hover:underline">
            View all guides
          </Link>
        </div>

        {guides.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {guides.map((blog) => (
              <Link
                key={blog.id}
                href={`/blogs/${blog.slug}`}
                className="flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-white p-4 transition-colors hover:border-[var(--primary)]/40"
              >
                <div className="space-y-2">
                  {blog.category && (
                    <span className="inline-block rounded-full bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                      {blog.category}
                    </span>
                  )}
                  <h3 className="text-sm font-black text-[var(--text-primary)] line-clamp-2">
                    {blog.title}
                  </h3>
                  {blog.excerpt && (
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-3">
                      {blog.excerpt}
                    </p>
                  )}
                </div>
                <span className="mt-3 text-xs font-bold text-[var(--primary)]">Read guide</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-white p-5 text-sm text-[var(--text-secondary)]">
            Home-loan guides covering pre-EMI vs full EMI, RERA funding checks, and eligibility rules are being prepared.{' '}
            <Link href="/loans/guides" className="font-bold text-[var(--primary)] hover:underline">
              Explore upcoming guide topics
            </Link>
            .
          </div>
        )}
      </section>

      <LoanAdvisorCta triggerSource="loans_hub" />
    </div>
  )
}
