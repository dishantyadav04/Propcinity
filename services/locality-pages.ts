import { cache } from 'react'
import { getCities, getLocalitiesByCity } from '@/services/locations'
import { getPublishedProjectsCached } from '@/services/projects'
import { slugify } from '@/lib/utils'
import { minUnitPrice, medianPricePerSqft } from '@/lib/project-metrics'
import { isLocalityIndexable, normalizePlace, placeMentions } from '@/lib/locality'
import type { Project } from '@/types/project'

export interface LocalityPage {
  city: { id: string; name: string }
  locality: { id: string; name: string }
  projects: Project[]
  stats: { count: number; minPrice: number | null; maxPrice: number | null; medianPpsf: number | null; readyCount: number; builders: string[] }
}

export const getLocalityPage = cache(async (citySlug: string, localitySlug: string): Promise<LocalityPage | null> => {
  const cities = await getCities()
  const city = cities.find((c) => c.is_active && slugify(c.name) === citySlug)
  if (!city) return null
  const localities = await getLocalitiesByCity(city.id)
  const locality = localities.find((l) => l.is_active && slugify(l.name) === localitySlug)
  if (!locality) return null

  const all = await getPublishedProjectsCached()
  const projects = all.filter(
    (p) => normalizePlace(p.city) === normalizePlace(city.name) && placeMentions(p.location, locality.name)
  )

  const prices = projects.map(minUnitPrice).filter((n): n is number => n != null)
  const ppsf = projects.map(medianPricePerSqft).filter((n): n is number => n != null).sort((a, b) => a - b)
  const mid = Math.floor(ppsf.length / 2)
  return {
    city: { id: city.id, name: city.name },
    locality: { id: locality.id, name: locality.name },
    projects,
    stats: {
      count: projects.length,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      medianPpsf: ppsf.length ? Math.round(ppsf.length % 2 ? ppsf[mid] : (ppsf[mid - 1] + ppsf[mid]) / 2) : null,
      readyCount: projects.filter((p) => p.constructionStatus === 'ready_to_move').length,
      builders: [...new Set(projects.map((p) => p.builderName).filter((b): b is string => Boolean(b)))],
    },
  }
})

/** Every active city × locality pair, for generateStaticParams. */
export async function getLocalityStaticParams(): Promise<{ city: string; locality: string }[]> {
  const out: { city: string; locality: string }[] = []
  try {
    for (const c of (await getCities()).filter((x) => x.is_active)) {
      for (const l of (await getLocalitiesByCity(c.id)).filter((x) => x.is_active)) {
        out.push({ city: slugify(c.name), locality: slugify(l.name) })
      }
    }
  } catch (err) {
    // Location reads need request-scoped cookies. During a build without a
    // request they can fail; pages still render on demand (dynamicParams=true).
    console.error('[locality-pages] could not precompute paths:', err)
  }
  return out
}

/** Pairs worth indexing (2+ projects): used by the sitemap and by internal links. */
export async function getIndexableLocalityPages(): Promise<{ city: string; locality: string }[]> {
  const pairs = await getLocalityStaticParams()
  const pages = await Promise.all(pairs.map((p) => getLocalityPage(p.city, p.locality)))
  return pairs.filter((_, i) => isLocalityIndexable(pages[i]?.stats.count ?? 0))
}
