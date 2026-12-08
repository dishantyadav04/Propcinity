import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, Car } from 'lucide-react'
import { getLocalityPage, getLocalityStaticParams } from '@/services/locality-pages'
import { formatINR } from '@/lib/finance-calculations'
import { formatPossession } from '@/lib/match-score'
import { minUnitPrice } from '@/lib/project-metrics'
import { isLocalityIndexable } from '@/lib/locality'
import { serializeJsonLd } from '@/lib/seo'
import { getDefaultLocalityReport } from '@/lib/locality-scoring'
import Card from '@/components/ui/Card'
import ScoreRing from '@/components/ui/ScoreRing'
import RangeBar from '@/components/ui/RangeBar'
import Chip from '@/components/ui/Chip'
import Badge from '@/components/ui/Badge'
import DataSourceNote from '@/components/ui/DataSourceNote'

export const revalidate = 3600
export const dynamicParams = true

type Params = Promise<{ city: string; locality: string }>
const BASE = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

export async function generateStaticParams() {
  return getLocalityStaticParams()
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { city, locality } = await params
  const data = await getLocalityPage(city, locality)
  if (!data) return {}
  const { stats } = data
  const where = `${data.locality.name}, ${data.city.name}`
  return {
    title: `${where} Locality Report: Score, Risks & Projects | Propcinity`,
    description: stats.count
      ? `Locality intelligence for ${where}: civic score, 5-year range, risk flags, and ${stats.count} tracked projects${stats.minPrice ? ` from ${formatINR(stats.minPrice)}` : ''}.`
      : `Locality intelligence and civic risk report for ${where}.`,
    alternates: { canonical: `/locations/${city}/${locality}` },
    robots: isLocalityIndexable(stats.count) ? undefined : { index: false, follow: true },
  }
}

export default async function LocalityPage({ params }: { params: Params }) {
  const { city, locality } = await params
  const data = await getLocalityPage(city, locality)
  if (!data) notFound()
  const { stats, projects } = data
  const where = `${data.locality.name}, ${data.city.name}`
  const report = getDefaultLocalityReport(data.locality.name, data.city.name, 'live_in')

  const faqs = [
    stats.medianPpsf && {
      q: `What is the price per sq ft in ${data.locality.name}?`,
      a: `Tracked projects on Propcinity in ${data.locality.name} have a median of about ${formatINR(stats.medianPpsf)} per sq ft. This reflects quoted prices, not registered sale values.`,
    },
    stats.builders.length > 0 && {
      q: `Which builders have projects in ${data.locality.name}?`,
      a: `Developers with tracked projects here include ${stats.builders.slice(0, 8).join(', ')}.`,
    },
    {
      q: `Are there ready-to-move projects in ${data.locality.name}?`,
      a: stats.readyCount > 0 ? `${stats.readyCount} of ${stats.count} tracked projects are ready to move.` : 'No tracked project is ready to move right now.',
    },
  ].filter(Boolean) as { q: string; a: string }[]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: BASE },
          { '@type': 'ListItem', position: 2, name: where, item: `${BASE}/locations/${city}/${locality}` },
        ],
      },
      {
        '@type': 'ItemList',
        itemListElement: projects.map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${BASE}/projects/${encodeURIComponent(p.slug)}`,
          name: p.name,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 pb-24 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />

      {/* Header + Locality Score Ring */}
      <Card padding="lg" className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
            Locality Intelligence Report
          </p>
          <h1
            className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {where}
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {stats.count} tracked project{stats.count === 1 ? '' : 's'}
            {stats.minPrice ? ` · from ${formatINR(stats.minPrice)}` : ''}
            {stats.medianPpsf ? ` · median ${formatINR(stats.medianPpsf)}/sq ft` : ''}
          </p>
          {report.commuteHints.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {report.commuteHints.map((hint) => (
                <Chip key={hint} icon={<Car className="h-3.5 w-3.5" aria-hidden="true" />}>
                  {hint}
                </Chip>
              ))}
            </div>
          )}
        </div>
        <ScoreRing
          score={report.finalScore}
          label={`${data.locality.name} locality score`}
          cappedAt={report.cappedAt}
          size="lg"
        />
      </Card>

      {/* 7 Civic & Market Indicators */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          7-indicator breakdown
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {report.indicators.map((ind) => (
            <Card key={ind.key} padding="md" className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{ind.label}</h3>
                <span className="text-base font-extrabold text-[var(--primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  {ind.score}/100
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${ind.score}%` }} />
              </div>
              {ind.valueLabel && <p className="text-xs text-[var(--text-secondary)]">{ind.valueLabel}</p>}
              <DataSourceNote source={ind.source} updatedAt={ind.updatedAt} stale={ind.stale} />
            </Card>
          ))}
        </div>
      </section>

      {/* Low / Base / High 5-year range */}
      <Card padding="lg" className="space-y-4">
        <RangeBar
          title={`${report.outlook.horizonYears}-Year Value Outlook (Annualised Range)`}
          lowLabel={`${report.outlook.lowPct}% / yr`}
          baseLabel={`${report.outlook.basePct}% / yr`}
          highLabel={`${report.outlook.highPct}% / yr`}
          assumptions={report.outlook.assumptions}
        />
        <DataSourceNote source={report.outlook.source} updatedAt={report.outlook.updatedAt} />
      </Card>

      {/* Risk flags */}
      <Card padding="lg" className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Planning &amp; locality risk flags
        </h2>
        <ul className="space-y-3">
          {report.riskFlags.map((flag, idx) => (
            <li key={`${flag.category}-${idx}`} className="flex flex-col gap-1.5 border-b border-[var(--border)] pb-3 last:border-b-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={flag.severity === 'green' ? 'success' : flag.severity === 'amber' ? 'warning' : 'danger'}>
                  {flag.severity.toUpperCase()}
                </Badge>
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {flag.category.replace('_', ' ')}
                </span>
              </div>
              <p className="text-sm text-[var(--text-primary)]">{flag.summary}</p>
              <DataSourceNote source={flag.source} updatedAt={flag.updatedAt} />
            </li>
          ))}
        </ul>
      </Card>

      {/* Curated shortlist preview (max 6 — never a long listing grid) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Top tracked projects in {data.locality.name}
          </h2>
          <Link href="/start" className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] hover:underline">
            <span>Personalise my shortlist</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {projects.length === 0 ? (
          <Card padding="md">
            <p className="text-sm text-[var(--text-secondary)]">
              No projects published in {data.locality.name} yet.{' '}
              <Link href="/start" className="font-bold text-[var(--primary)] hover:underline">
                Build your decision profile
              </Link>{' '}
              and an advisor will brief you directly.
            </p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {projects.slice(0, 6).map((p) => (
              <li key={p.id}>
                <Card padding="md" className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <Link href={`/projects/${p.slug}`} className="text-base font-bold text-[var(--text-primary)] hover:text-[var(--primary)]">
                      {p.name}
                    </Link>
                    <p className="text-xs text-[var(--text-muted)]">
                      {p.builderName} · {p.location} · {formatPossession(p)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {minUnitPrice(p) ? `From ${formatINR(minUnitPrice(p)!)}` : 'Price on request'}
                    </span>
                    <Link href={`/projects/${p.slug}`} className="text-xs font-bold text-[var(--primary)] hover:underline">
                      View brief
                    </Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Questions about {data.locality.name}
        </h2>
        {faqs.map((f) => (
          <Card key={f.q} padding="sm">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{f.q}</h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{f.a}</p>
          </Card>
        ))}
      </section>
    </div>
  )
}
