import Link from 'next/link'
import {
  ArrowRight,
  Calculator,
  Car,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Landmark,
  Percent,
  ReceiptText,
  Scale,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import Card from '@/components/ui/Card'
import Chip from '@/components/ui/Chip'
import ScoreRing from '@/components/ui/ScoreRing'
import RangeBar from '@/components/ui/RangeBar'
import DataSourceNote from '@/components/ui/DataSourceNote'
import AdvisorCard from '@/components/consulting/AdvisorCard'
import { MOCK_PUBLIC_ADVISORS, type PublicAdvisor } from '@/lib/mock-advisors'

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Profile',
    description: 'Map your comfortable budget, EMI or cash outlay, commute anchors, and family needs.',
  },
  {
    num: '02',
    title: 'Shortlist',
    description: 'Receive 5 to 10 Pune projects ranked by fit, civic reality, and risk flags — no endless scroll.',
  },
  {
    num: '03',
    title: 'Compare',
    description: 'Review up to 3 finalists side by side in your Decision Room with a dedicated human advisor.',
  },
  {
    num: '04',
    title: 'Verify',
    description: 'Licensed advocate sign-off on title, MahaRERA, approvals, and locality risks before you book.',
  },
  {
    num: '05',
    title: 'Handover',
    description: 'One shared case file through negotiation, loan or payment schedule, registration, and snagging.',
  },
]

const HOME_GUIDES = [
  {
    category: 'Legal',
    title: 'How to read a MahaRERA project page in 5 minutes',
    summary: 'Spot revised possession dates, pending litigations, and architect certificates before visiting a site office.',
    readTime: '6 min read',
  },
  {
    category: 'Finance',
    title: 'Carpet area vs loading: what Pune buyers actually pay for',
    summary: 'Why two homes with the same quoted area can differ by 18% in usable living space.',
    readTime: '5 min read',
  },
  {
    category: 'Pune Civic',
    title: 'PMC vs PCMC vs PMRDA: water, tax, and infrastructure reality',
    summary: 'A practical comparison of municipal corporations across Pune growth corridors.',
    readTime: '8 min read',
  },
]

const HOME_FAQS = [
  {
    question: 'Is Propcinity really free for buyers?',
    answer:
      'Yes. Buyers never pay Propcinity a fee or brokerage. Our advisors are salaried and our recommendations do not change based on which project you pick.',
  },
  {
    question: 'How is Propcinity different from a property portal?',
    answer:
      'Portals profit from showing thousands of listings and forwarding your phone number to multiple brokers. We replace scrolling with a 5 to 10 project shortlist, transparent locality evidence, and one dedicated human advisor.',
  },
  {
    question: 'Does AI give legal or tax advice?',
    answer:
      'Never. AI helps organise facts and summarise documents faster, while every legal verification summary before booking is reviewed and signed off by a human licensed advocate.',
  },
  {
    question: 'Do you support both loan buyers and cash buyers?',
    answer:
      'Yes. Loan buyers get EMI stress-testing, FOIR readiness checks, and pre-approval guidance. Cash buyers get independent title checks, escrow discipline, and stage-linked payment reviews.',
  },
]

export function ConsultingHome({
  advisors = MOCK_PUBLIC_ADVISORS.slice(0, 3),
}: {
  advisors?: PublicAdvisor[]
}) {
  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)]">
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
            Independent Pune Home-Buying Advisory
          </p>
          <h1
            className="mt-4 text-4xl font-extrabold leading-[1.06] tracking-tight text-[var(--text-primary)] sm:text-6xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Decide, don&apos;t scroll.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            Skip hundreds of noisy listings. Build a decision profile, get a curated shortlist of 5 to 10 Pune homes with honest risks, and work with a human advisor from first shortlist to handover.
          </p>
          <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <Link
              href="/start"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-7 text-base font-bold text-white shadow-[var(--shadow-primary)] transition-opacity hover:opacity-90 sm:w-auto"
            >
              <span>Build my decision profile</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="text-sm font-medium text-[var(--text-muted)]">
              Free for buyers. No spam calls.
            </span>
          </div>
        </div>
      </section>

      {/* 5-step How it works */}
      <section className="border-t border-[var(--border)] bg-[var(--surface-raised)]/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                The Advisory Process
              </p>
              <h2
                className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                How it works
              </h2>
            </div>
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline"
            >
              <span>See the full 12-stage journey</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <Card key={step.num} padding="md" className="flex flex-col justify-between">
                <div>
                  <span
                    className="text-xl font-extrabold text-[var(--primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {step.num}
                  </span>
                  <h3
                    className="mt-3 text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {step.description}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Loan vs Cash buyer journeys */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            Tailored Buying Paths
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Advisory built for how you fund
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card padding="lg" className="flex flex-col justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-light)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
                <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Loan buyers</span>
              </div>
              <h3
                className="mt-4 text-xl font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Loan-led buying journey
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Structured around realistic FOIR ratios, bank pre-sanction timing, and total upfront cash needs beyond down payment.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[var(--text-primary)]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>Realistic loan range and EMI stress-testing before site visits</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>Stamp duty, registration, and GST cash buffer mapped upfront</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>Construction-linked disbursement tracking through possession</span>
                </li>
              </ul>
            </div>
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline"
            >
              <span>Check your loan readiness</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>

          <Card padding="lg" className="flex flex-col justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-raised)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cash buyers</span>
              </div>
              <h3
                className="mt-4 text-xl font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Capital-led buying journey
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                Built for self-funded buyers purchasing flats, independent houses, or NA land where no bank legal team is reviewing title.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[var(--text-primary)]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>Independent licensed advocate title search and DP reservation check</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>Milestone-linked payment schedules verified against RERA escrow</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span>Total all-in outlay comparison across ready vs under-construction homes</span>
                </li>
              </ul>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline"
            >
              <span>Explore flat, house, and land advisory</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Locality intelligence preview */}
      <section id="locations" className="border-y border-[var(--border)] bg-[var(--surface-raised)]/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                Locality Intelligence
              </p>
              <h2
                className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Evidence before emotion.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Every Pune micro-market is scored on civic infrastructure, water reliability, connectivity, and legal risks — never demographic or community data. Any red risk flag automatically caps the locality score at 60.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {['Baner', 'Wakad', 'Kharadi', 'Hinjewadi', 'Kothrud'].map((area) => (
                  <Link
                    key={area}
                    href={`/locations/pune/${area.toLowerCase()}`}
                    className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                  >
                    {area}
                  </Link>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <Card padding="lg" className="space-y-6">
                <div className="flex flex-col justify-between gap-5 border-b border-[var(--border)] pb-6 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Pune West
                      </span>
                      <Chip tone="fit">Strong Livability</Chip>
                    </div>
                    <h3
                      className="mt-2 text-2xl font-bold text-[var(--text-primary)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Baner
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Chip tone="neutral" icon={<Car className="h-3.5 w-3.5" aria-hidden="true" />}>
                        Hinjewadi 22 min
                      </Chip>
                      <Chip tone="neutral" icon={<Car className="h-3.5 w-3.5" aria-hidden="true" />}>
                        Baner Rd 8 min
                      </Chip>
                    </div>
                  </div>
                  <ScoreRing score={78} label="Baner locality score" size="lg" />
                </div>

                <RangeBar
                  title="5-Year Value Outlook (Annualised Range)"
                  lowLabel="4.2% / yr"
                  baseLabel="6.8% / yr"
                  highLabel="9.1% / yr"
                  assumptions="Base assumes Metro Line 3 operations by 2027 and steady IT corridor demand; Low accounts for Balewadi–Baner link road supply overhang. Illustrative range, not a guaranteed return."
                />

                <div className="border-t border-[var(--border)] pt-4">
                  <DataSourceNote
                    source="PMC DP & MahaRERA"
                    updatedAt="2026-11-12"
                  />
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Verification before you book */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            Legal &amp; Locality Due Diligence
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Verification before you book
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            We gate booking behind a structured verification summary reviewed and signed off by a human licensed advocate — never verbal sales assurances or AI legal guesses.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          <Card padding="lg">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-light)] text-[var(--primary)]">
              <Scale className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3
              className="mt-4 text-lg font-bold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Licensed Advocate Sign-off
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Every verification opinion is signed off by a practising advocate with name and review date visible inside your case file.
            </p>
          </Card>

          <Card padding="lg">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-light)] text-[var(--primary)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3
              className="mt-4 text-lg font-bold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Title, Approvals &amp; MahaRERA
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Checks cover ownership chain, sanctioned PMC/PCMC plans, commencement certificates, MahaRERA filings, and draft sale agreement terms.
            </p>
          </Card>

          <Card padding="lg">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-light)] text-[var(--primary)]">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3
              className="mt-4 text-lg font-bold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Locality Risk Flags
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Development plan roads, zoning, reservations, flood lines, and adjacent disputes are graded Green, Amber, or Red before you commit.
            </p>
          </Card>
        </div>
      </section>

      {/* Advisor strip */}
      <section className="border-y border-[var(--border)] bg-[var(--surface-raised)]/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                Human Expertise
              </p>
              <h2
                className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Meet your Pune advisors
              </h2>
            </div>
            <Link
              href="/advisors"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline"
            >
              <span>View all advisors</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {advisors.slice(0, 3).map((advisor) => (
              <AdvisorCard key={advisor.id} advisor={advisor} />
            ))}
          </div>
        </div>
      </section>

      {/* Calculators strip */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Affordability Tools
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Run the real numbers first
            </h2>
          </div>
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline"
          >
            <span>Open all calculators</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              icon: Calculator,
              title: 'Budget Readiness',
              desc: 'Calculate your realistic all-in ceiling from income, existing EMIs, and liquid down payment.',
              cta: 'Open Budget tool',
            },
            {
              icon: Percent,
              title: 'EMI Stress-Test',
              desc: 'See how your monthly outflow behaves if home-loan interest rates shift over your tenure.',
              cta: 'Open EMI tool',
            },
            {
              icon: ReceiptText,
              title: 'Total Cost of Ownership',
              desc: 'Factor in Maharashtra stamp duty, registration, GST, legal costs, and upfront maintenance.',
              cta: 'Open Total Cost tool',
            },
          ].map((tool) => (
            <Link key={tool.title} href="/tools" className="group block">
              <Card interactive padding="lg" className="flex h-full flex-col justify-between gap-5">
                <div>
                  <tool.icon className="h-6 w-6 text-[var(--primary)]" aria-hidden="true" />
                  <h3
                    className="mt-4 text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {tool.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {tool.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--primary)]">
                  <span>{tool.cta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Dark Trust Section */}
      <section className="bg-[var(--surface-dark)] text-[var(--text-inverse)]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#FF8A65]">
              Our Independence Charter
            </p>
            <h2
              className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Free for buyers. Same advice whichever project you pick.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-white/75">
              We never rank projects by commercial incentives, and our advisors are never incentivised to steer you toward one developer over another. Read how we keep scoring and due diligence independent.
            </p>
            <Link
              href="/trust"
              className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-white/25 px-5 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              <span>Read our Trust Charter</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Guides preview */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Buyer Handbooks
            </p>
            <h2
              className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Plain-language Pune guides
            </h2>
          </div>
          <Link
            href="/guides"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline"
          >
            <span>Browse all guides</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {HOME_GUIDES.map((guide) => (
            <Link key={guide.title} href="/guides" className="block">
              <Card interactive padding="lg" className="flex h-full flex-col justify-between gap-5">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                    {guide.category}
                  </span>
                  <h3
                    className="mt-3 text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {guide.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {guide.summary}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  {guide.readTime}
                </span>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* FAQ accordion */}
      <section className="border-t border-[var(--border)] bg-[var(--surface-raised)]/60">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">
            Common Questions
          </p>
          <h2
            className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Frequently asked questions
          </h2>

          <div className="mt-8 space-y-3">
            {HOME_FAQS.map((item) => (
              <details
                key={item.question}
                className="group rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]"
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-base font-bold text-[var(--text-primary)]">
                  <span>{item.question}</span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-[var(--border)] px-5 py-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.answer}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <Card variant="tint" padding="lg" className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2
              className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Start with clarity, not a site visit.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Takes under 3 minutes. Your budget readiness, shortlist, and advisor brief stay saved in one private case file.
            </p>
          </div>
          <Link
            href="/start"
            className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-7 text-base font-bold text-white shadow-[var(--shadow-primary)] transition-opacity hover:opacity-90 md:w-auto"
          >
            <span>Build my decision profile</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Card>
      </section>
    </div>
  )
}

export default ConsultingHome
