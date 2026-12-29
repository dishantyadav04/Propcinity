import { MetadataRoute } from 'next'
import { getPublishedProjectsForSitemap } from '@/services/projects'
import { getPublishedBlogsForSitemap } from '@/services/blogs'
import { getIndexableLocalityPages } from '@/services/locality-pages'
import { PUBLIC_STATIC_PATHS } from '@/lib/seo'

// Rebuild hourly so unpublished / renamed projects and new blogs don't sit in a
// build-time snapshot until the next deploy.
export const revalidate = 3600

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

// Next.js writes <loc> into the XML WITHOUT escaping. A slug containing "&", "<" or "'"
// (e.g. "kolte-patil-&-co") makes the whole sitemap invalid XML
// ("xmlParseEntityRef: no name"), so Google rejects the file. Percent-encode every slug.
const seg = (slug: string) => encodeURIComponent(slug).replace(/'/g, '%27')

// Next.js sitemap files are capped at 50,000 URLs each. Comfortably under
// that today; if projects+blogs ever approach it, switch to a sitemap index
// (generateSitemaps — see the setup notes for how).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let projectEntries: MetadataRoute.Sitemap = []
  try {
    const projects = await getPublishedProjectsForSitemap()
    projectEntries = projects.map((p) => ({
      url: `${BASE_URL}/projects/${seg(p.slug)}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))
  } catch (err) {
    console.error('[sitemap] Failed to load projects:', err)
  }

  let blogEntries: MetadataRoute.Sitemap = []
  try {
    const blogs = await getPublishedBlogsForSitemap()
    blogEntries = blogs.map((b) => ({
      url: `${BASE_URL}/blogs/${seg(b.slug)}`,
      lastModified: new Date(b.updatedAt),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))
  } catch (err) {
    console.error('[sitemap] Failed to load blogs:', err)
  }

  // Locality landing pages worth indexing (2+ published projects).
  let localityEntries: MetadataRoute.Sitemap = []
  try {
    const pages = await getIndexableLocalityPages()
    localityEntries = pages.map((p) => ({
      url: `${BASE_URL}/locations/${seg(p.city)}/${seg(p.locality)}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))
  } catch (err) {
    console.error('[sitemap] Failed to load localities:', err)
  }

  // Static public pages come from PUBLIC_STATIC_PATHS (lib/seo.ts), so a new page can't be forgotten.
  // Per-page hints below are optional; anything not listed gets a sensible default.
  const STATIC_HINTS: Record<string, { changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly'; priority: number }> = {
    '/explore': { changeFrequency: 'daily', priority: 0.9 },
    '/rera': { changeFrequency: 'daily', priority: 0.9 },
    '/loans': { changeFrequency: 'weekly', priority: 0.8 },
    '/loans/affordability': { changeFrequency: 'weekly', priority: 0.8 },
    '/loans/emi-calculator': { changeFrequency: 'weekly', priority: 0.8 },
    '/loans/compare': { changeFrequency: 'weekly', priority: 0.8 },
    '/loans/guides': { changeFrequency: 'weekly', priority: 0.7 },
    '/blogs': { changeFrequency: 'daily', priority: 0.8 },
    '/compare': { changeFrequency: 'weekly', priority: 0.7 },
    '/about': { changeFrequency: 'monthly', priority: 0.6 },
    '/faq': { changeFrequency: 'monthly', priority: 0.6 },
    '/contact': { changeFrequency: 'monthly', priority: 0.5 },
    '/privacy-policy': { changeFrequency: 'yearly', priority: 0.3 },
    '/terms-and-conditions': { changeFrequency: 'yearly', priority: 0.3 },
    '/cookies': { changeFrequency: 'yearly', priority: 0.3 },
  }
  const DEFAULT_HINT = { changeFrequency: 'monthly' as const, priority: 0.5 }

  const staticEntries: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    ...PUBLIC_STATIC_PATHS.map((path) => ({
      url: `${BASE_URL}${path}`,
      lastModified: new Date(),
      ...(STATIC_HINTS[path] ?? DEFAULT_HINT),
    })),
  ]

  return [...staticEntries, ...projectEntries, ...blogEntries, ...localityEntries]
}