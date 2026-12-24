import Link from "next/link";
import { ShieldCheck, Check } from "lucide-react";
import { DesktopStats, MobileStats } from "@/components/home/HomeStats";
import { CRITERIA_ICONS } from "@/components/property/MatchBreakdown";
import { CRITERIA_LABELS, CRITERIA_ORDER, CRITERIA_DESCRIPTIONS } from "@/lib/match-labels";
import type { Metadata } from 'next';
import { canonicalUrl } from '@/lib/seo';

export const metadata: Metadata = {
  alternates: { canonical: canonicalUrl('/') },
};

const SAMPLE_CRITERIA = [
  { label: 'Budget alignment', value: 94, note: 'Fits ₹1.25 Cr ceiling' },
  { label: 'Locality & commute', value: 88, note: 'Baner · 12 min to Hinjawadi' },
  { label: 'Configuration & carpet', value: 91, note: '3 BHK · 1,140 sq ft' },
  { label: 'Possession timeline', value: 82, note: 'Dec 2027 (MahaRERA)' },
  { label: 'RERA & legal record', value: 96, note: 'Registered · Zero litigation' },
];

function DossierSpecimen() {
  return (
    <aside
      aria-label="Illustrative Propcinity project dossier"
      className="overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
    >
      {/* Dossier header bar */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-dark)] px-5 py-3.5 text-[var(--text-inverse)]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#B8B3A8]">Illustrative buyer dossier</p>
          <p
            className="truncate text-base font-bold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sample 3 BHK Evaluation
          </p>
        </div>
        <div className="shrink-0 rounded-[var(--radius-xs)] border border-[#4ADE80]/30 bg-[#15803D]/20 px-2.5 py-1 font-mono text-xs font-semibold text-[#86EFAC]">
          90% match
        </div>
      </div>

      {/* Key metrics strip */}
      <div className="grid grid-cols-3 divide-x divide-[var(--border)] border-b border-[var(--border)] bg-[var(--background)]/70">
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--text-muted)]">All-in est.</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">₹1.22 Cr</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--text-muted)]">Rate / sq ft</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">₹9,850</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-[var(--text-muted)]">RERA status</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verified
          </p>
        </div>
      </div>

      {/* Factor breakdown */}
      <div className="space-y-3.5 p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-[var(--text-primary)]">Preference fit breakdown</p>
          <span className="font-mono text-xs text-[var(--text-muted)]">Sample data</span>
        </div>

        <ul className="space-y-3">
          {SAMPLE_CRITERIA.map((row) => (
            <li key={row.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                <span className="font-mono font-semibold text-[var(--text-secondary)]">{row.value}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--surface-raised)]">
                <div
                  className="h-full bg-[var(--primary)]"
                  style={{ width: `${row.value}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-muted)]">{row.note}</p>
            </li>
          ))}
        </ul>

        <div className="border-t border-[var(--border)] pt-3.5 text-xs text-[var(--text-secondary)]">
          Includes honest project trade-offs, MahaRERA filing history, and indicative bank EMI math before you visit the site.
        </div>
      </div>
    </aside>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[var(--background)] overflow-x-hidden">
      {/* ── Hero: Asymmetric Architectural Dossier ──────────── */}
      <section className="architectural-grid relative border-b border-[var(--border)]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left thesis column */}
            <div className="space-y-7 lg:col-span-7">
              <h1
                className="text-4xl font-bold leading-[1.04] tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.75rem]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Choose the right property with verified facts, not listing noise.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                Propcinity scores Pune residential projects against your budget, carpet area, commute, and possession timeline, pairs every card with MahaRERA status and loan math, and assigns one channel partner at zero buyer brokerage.
              </p>

              {/* Primary + secondary actions */}
              <div className="space-y-2.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    href="/brief"
                    className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-7 py-3 text-base font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
                  >
                    Build my shortlist (60s)
                  </Link>
                  <Link
                    href="/explore"
                    className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-7 py-3 text-base font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
                  >
                    Explore Projects
                  </Link>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  No sign-up required to filter, score Match %, or check loan eligibility.
                </p>
              </div>

              {/* Verified live platform stats strip */}
              <DesktopStats />
            </div>

            {/* Right signature specimen column */}
            <div className="lg:col-span-5">
              <DossierSpecimen />
            </div>
          </div>
        </div>
      </section>

      <MobileStats />

      {/* ── Process Ledger (Dark Architectural Ink Band) ────── */}
      <section className="bg-[var(--surface-dark)] text-[var(--text-inverse)]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "HowTo",
              "name": "How Propcinity works",
              "description": "How buyers find and secure the right property using Propcinity's AI matching and channel-partner negotiation.",
              "step": [
                { "@type": "HowToStep", "name": "Tell us what you want", "text": "Share your budget, location, and purpose. We build your buyer profile." },
                { "@type": "HowToStep", "name": "We curate your matches", "text": "Our AI generates Match % scores and honest pros and cons, narrowing thousands of listings to a shortlist." },
                { "@type": "HowToStep", "name": "We negotiate on your behalf", "text": "As your channel partner, we negotiate pricing and terms with the developer and support you through to possession — at zero cost to you." },
              ],
            }),
          }}
        />
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-8 md:flex-row md:items-end">
            <h2
              className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              How Propcinity works
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-[#C2BDB2] sm:text-base">
              Three steps from brief to possession. Builders pay our channel partner commission, so buyer advisory stays free.
            </p>
          </div>

          <ol className="grid grid-cols-1 divide-y divide-white/15 md:grid-cols-3 md:divide-x md:divide-y-0">
            {[
              {
                step: '1',
                title: 'Set your buyer brief',
                desc: 'Share budget, preferred localities, BHK needs, and possession window in a short onboarding flow.',
              },
              {
                step: '2',
                title: 'Inspect scored shortlists',
                desc: 'Review 5 to 10 high-fit projects with transparent Match % breakdowns, MahaRERA records, and real trade-offs.',
              },
              {
                step: '3',
                title: 'Visit and negotiate with backup',
                desc: 'One dedicated advisor coordinates site visits, home loan math, and developer negotiation through possession.',
              },
            ].map((item) => (
              <li
                key={item.step}
                className="flex flex-col justify-between gap-4 py-8 md:px-8 md:first:pl-0 md:last:pr-0"
              >
                <div className="space-y-3">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--primary)]/50 bg-[var(--primary)]/15 font-mono text-xs font-semibold text-[#FF8C66]">
                    {item.step}
                  </span>
                  <h3
                    className="text-xl font-bold text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#C2BDB2]">
                    {item.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {/* Integrated business model strip */}
          <div className="mt-6 flex flex-col items-start justify-between gap-6 border-t border-white/15 pt-8 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p
                className="text-lg font-bold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Builders pay us. Buyers pay ₹0.
              </p>
              <p className="text-sm text-[#B8B3A8]">
                We earn standard channel partner commission from developers when you book. Your shortlist is ranked solely by preference fit.
              </p>
            </div>
            <Link
              href="/brief"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-hover)]"
            >
              Build 60s brief
            </Link>
          </div>
        </div>
      </section>

      {/* ── What Match % measures (Editorial 2-column index) ── */}
      <section className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-4">
              <h2
                className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                What Match&nbsp;% measures
              </h2>
              <p className="text-base leading-relaxed text-[var(--text-secondary)]">
                Every score is computed directly from your saved preferences. Open the breakdown on any project card to inspect each weight and reason.
              </p>
              <p className="border-l-2 border-[var(--border-strong)] pl-3 text-xs leading-relaxed text-[var(--text-muted)]">
                Match % reflects preference fit. It is not legal certification or an investment return forecast.
              </p>
            </div>

            <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-8">
              {CRITERIA_ORDER.map((key) => {
                const Icon = CRITERIA_ICONS[key];
                return (
                  <li
                    key={key}
                    className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4"
                  >
                    <div className="flex items-center gap-2.5 sm:col-span-5">
                      <Icon className="h-4 w-4 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {CRITERIA_LABELS[key]}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:col-span-7">
                      {CRITERIA_DESCRIPTIONS[key]}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* ── Comparison Ledger ───────────────────────────────── */}
      <section className="border-b border-[var(--border)] bg-[var(--background)]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mb-10 flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <h2
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Propcinity vs listing portals
            </h2>
            <p className="max-w-md text-sm text-[var(--text-secondary)]">
              Built for buyers making a decision, not brokers buying lead volume.
            </p>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
            <table className="w-full min-w-[520px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)]/70">
                  <th scope="col" className="w-1/2 px-5 py-3.5 text-xs font-semibold text-[var(--text-secondary)]">
                    Typical listing portals
                  </th>
                  <th scope="col" className="w-1/2 border-l border-[var(--border)] px-5 py-3.5 text-xs font-semibold text-[var(--primary-strong)]">
                    Propcinity
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {[
                  ['Hundreds of duplicate listings to filter manually', '5 to 10 preference-scored picks with clear trade-offs'],
                  ['Phone number shared with multiple cold-calling brokers', 'One dedicated channel partner assigned when you ask'],
                  ['Basic price ranges without full ownership math', 'Match % breakdown, MahaRERA checks, and total loan cost'],
                  ['Brokerage fees or opaque developer push', 'Zero brokerage for buyers, ranked by your brief'],
                  ['Support ends once a site visit is booked', 'Pricing negotiation and support through possession'],
                ].map(([other, ours]) => (
                  <tr key={other}>
                    <td className="px-5 py-4 text-sm text-[var(--text-secondary)]">{other}</td>
                    <td className="border-l border-[var(--border)] px-5 py-4 text-sm font-medium text-[var(--text-primary)]">
                      <span className="inline-flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                        <span>{ours}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── Anchored Close CTA ──────────────────────────────── */}
      <section className="bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:py-20">
          <div className="max-w-xl space-y-2">
            <h2
              className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ready to narrow your Pune shortlist?
            </h2>
            <p className="text-base text-[var(--text-secondary)]">
              Create your buyer brief in about a minute, or browse scored projects directly before signing up.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/brief"
              className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-7 py-3 text-base font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
            >
              Build my shortlist
            </Link>
            <Link
              href="/loans"
              className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-6 py-3 text-base font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
            >
              Check Loan Eligibility
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
