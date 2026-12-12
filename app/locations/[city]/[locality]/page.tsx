import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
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
      a: stats.readyCount > 0 ? `${stats.readyCount} of ${stats.count} listed projects are ready to move.` : 'No listed project is ready to move right now.',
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
          '@type': 'ListItem', position: i + 1, url: `${BASE}/projects/${encodeURIComponent(p.slug)}`, name: p.name,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 pb-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <h1 className="text-3xl font-black" style={{ fontFamily: 'var(--font-display)' }}>Flats in {where}</h1>
      <p className="mt-2 text-[var(--text-secondary)]">
        {stats.count} project{stats.count === 1 ? '' : 's'}
        {stats.minPrice ? `, from ${formatINR(stats.minPrice)}` : ''}
        {stats.medianPpsf ? `, median ${formatINR(stats.medianPpsf)}/sq ft` : ''}.
      </p>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {projects.map((p) => (
          <li key={p.id} className="rounded-xl border border-[var(--border)] bg-white p-4">
            <Link href={`/projects/${p.slug}`} className="font-bold hover:underline">{p.name}</Link>
            <p className="text-xs text-[var(--text-muted)]">{p.builderName} · {p.location}</p>
            <p className="mt-2 text-sm">{minUnitPrice(p) ? `From ${formatINR(minUnitPrice(p)!)}` : 'Price on request'} · {formatPossession(p)}</p>
          </li>
        ))}
      </ul>
      {projects.length === 0 && <p className="mt-6">No projects listed here yet. <Link href="/explore" className="font-bold text-[var(--primary)]">Explore all projects</Link></p>}

      <section className="mt-10 space-y-4">
        <h2 className="text-xl font-bold">Questions about {data.locality.name}</h2>
        {faqs.map((f) => (
          <div key={f.q}><h3 className="font-semibold">{f.q}</h3><p className="text-sm text-[var(--text-secondary)]">{f.a}</p></div>
        ))}
      </section>
    </main>
  )
}
