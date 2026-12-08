import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Building2, FileCheck2, Handshake, Home, KeyRound, LandPlot } from 'lucide-react'
import Card from '@/components/ui/Card'
import FreeBuyerBadge from '@/components/trust/FreeBuyerBadge'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Services — Buyer-Side Real Estate Consulting | Propcinity',
  description:
    'Independent Pune consulting for flats, independent houses, and land — covering shortlisting, locality diligence, advocate verification, negotiation, and handover.',
  alternates: { canonical: canonicalUrl('/services') },
}

const PROPERTY_TYPES = [
  { icon: Building2, title: 'Flats & Apartments', body: 'RERA carpet-area audits, loading comparisons, builder delivery history, and society handover benchmarks across Pune.' },
  { icon: Home, title: 'Independent Houses & Villas', body: 'Land title chain verification, structural and approach-road checks, PMC/PCMC/PMRDA sanctions, and civic utility reality.' },
  { icon: LandPlot, title: 'NA Plots & Land', body: '30-year title search, NA conversion orders, DP reservation overlays, zoning, and dispute checks before any advance.' },
]

const ADVISORY_PILLARS = [
  { icon: FileCheck2, title: 'Advocate-Signed Verification', body: 'Every project gets a Green, Amber, or Red verification summary signed off by a licensed advocate before booking.' },
  { icon: Handshake, title: 'Benchmark-Backed Negotiation', body: 'Compare quoted terms against verified locality price medians and total all-in cost so you negotiate with evidence.' },
  { icon: KeyRound, title: 'Post-Booking & Handover', body: 'Track payment milestones, run property-type snagging inspections, and organise registered agreements in one case vault.' },
]

export default function ServicesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-3xl">
        <FreeBuyerBadge />
        <h1
          className="mt-4 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          End-to-end consulting for Pune homebuyers.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
          We support loan buyers and cash buyers across flats, independent houses, and land — keeping advice consistent regardless of which property you choose.
        </p>
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
          Property types we advise on
        </h2>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
          {PROPERTY_TYPES.map((item) => (
            <Card key={item.title} padding="lg">
              <item.icon className="h-6 w-6 text-[var(--primary)]" aria-hidden="true" />
              <h3 className="mt-4 text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.body}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
          What is included in your case file
        </h2>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
          {ADVISORY_PILLARS.map((item) => (
            <Card key={item.title} variant="raised" padding="lg">
              <item.icon className="h-6 w-6 text-[var(--primary)]" aria-hidden="true" />
              <h3 className="mt-4 text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.body}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <div className="mt-12">
        <Link
          href="/start"
          className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-7 text-base font-bold text-white shadow-[var(--shadow-primary)] hover:opacity-90"
        >
          <span>Start my decision profile</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
