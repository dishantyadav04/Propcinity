import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronDown, ChevronRight, MapPin } from 'lucide-react'
import { getLocalityPage, getLocalityStaticParams } from '@/services/locality-pages'
import { formatINR } from '@/lib/finance-calculations'
import { formatPossession } from '@/lib/match-score'
import { minUnitPrice } from '@/lib/project-metrics'
import { isLocalityIndexable } from '@/lib/locality'
import { serializeJsonLd } from '@/lib/seo'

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
    title: `Flats in ${where}: Prices, Builders & RERA | Propcinity`,
    description: stats.count
      ? `${stats.count} projects in ${where}${stats.minPrice ? ` from ${formatINR(stats.minPrice)}` : ''}. Compare prices, possession dates and builder track records.`
      : `Explore new projects in ${where}.`,
    alternates: { canonical: `/locations/${city}/${locality}` },
    robots: isLocalityIndexable(stats.count) ? undefined : { index: false, follow: true }, // thin pages stay out of search
  }
}

export default async function LocalityPage({ params }: { params: Params }) {
  const { city, locality } = await params
  const data = await getLocalityPage(city, locality)
  if (!data) notFound()
  const { stats, projects } = data
  const where = `${data.locality.name}, ${data.city.name}`

  const faqs = [
    stats.medianPpsf && {
      q: `What is the price per sq ft in ${data.locality.name}?`,
      a: `Listed projects on Propcinity in ${data.locality.name} have a median of about ${formatINR(stats.medianPpsf)} per sq ft. This reflects listed prices, not registered sale values.`,
    },
    stats.builders.length > 0 && {
      q: `Which builders have projects in ${data.locality.name}?`,
      a: `Builders with listed projects here include ${stats.builders.slice(0, 8).join(', ')}.`,
    },
    {
      q: `Are there ready-to-move projects in ${data.locality.name}?`,
      a:
        stats.readyCount > 0
          ? `${stats.readyCount} of ${stats.count} listed projects are ready to move.`
          : 'No listed project is ready to move right now.',
    },
  ].filter(Boolean) as { q: string; a: string }[]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Explore', item: `${BASE}/explore` },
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
    <div className="min-h-screen bg-[var(--background)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      {/* Editorial locality header */}
      <header className="architectural-grid border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Link
              href="/explore"
              className="font-medium transition-colors duration-150 hover:text-[var(--primary-strong)]"
            >
              Explore
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{data.city.name}</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-semibold text-[var(--text-primary)]">{data.locality.name}</span>
          </nav>

          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-strong)]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Locality brief
          </p>
          <h1
            className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Flats in {where}
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {stats.count} project{stats.count === 1 ? '' : 's'}
            {stats.minPrice ? `, from ${formatINR(stats.minPrice)}` : ''}
            {stats.medianPpsf ? `, median ${formatINR(stats.medianPpsf)}/sq ft` : ''}.
          </p>

          {/* Architectural locality metrics strip */}
          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Listed projects</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                {stats.count}
              </dd>
            </div>
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Starting price</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                {stats.minPrice ? formatINR(stats.minPrice) : 'On request'}
              </dd>
            </div>
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Median rate</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                {stats.medianPpsf ? `${formatINR(stats.medianPpsf)}/sq ft` : 'On request'}
              </dd>
            </div>
            <div className="bg-[var(--background)] px-4 py-3">
              <dt className="text-xs text-[var(--text-muted)]">Ready to move</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                {stats.readyCount}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 pb-24 sm:px-6 sm:py-10">
        {projects.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2">
            {projects.map((p) => {
              const startingPrice = minUnitPrice(p)
              return (
                <li
                  key={p.id}
                  className="card-hover flex flex-col rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
                >
                  <Link
                    href={`/projects/${p.slug}`}
                    className="text-base font-bold text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--primary-strong)] hover:underline"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {p.name}
                  </Link>
                  <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
                    {p.builderName}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">{p.location}</p>
                  <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-[var(--border)] pt-3.5">
                    <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                      {startingPrice ? `From ${formatINR(startingPrice)}` : 'Price on request'}
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {formatPossession(p)}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              No projects listed here yet.{' '}
              <Link
                href="/explore"
                className="font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Explore all projects
              </Link>
            </p>
          </div>
        )}

        {/* Locality FAQs */}
        {faqs.length > 0 && (
          <section className="mt-12 space-y-5">
            <h2
              className="text-xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Questions about {data.locality.name}
            </h2>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
              {faqs.map((f) => (
                <details key={f.q} className="group" open>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 transition-colors duration-150 select-none hover:bg-[var(--background)]">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{f.q}</h3>
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--text-muted)] transition-transform duration-150 group-open:rotate-180">
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </summary>
                  <div className="border-t border-[var(--border)] bg-[var(--background)]/50 px-5 py-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {f.a}
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
