const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

/**
 * Builds an absolute canonical URL for a given site path.
 * Usage: canonicalUrl('/about') -> 'https://propcinity.in/about'
 */
export function canonicalUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return normalizedPath === '/' ? BASE_URL : `${BASE_URL}${normalizedPath}`
}

/**
 * Serializes structured data for a <script type="application/ld+json"> tag.
 * Escapes "<" so a value containing "</script>" cannot break out of the tag.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/**
 * SINGLE SOURCE OF TRUTH for which static routes exist.
 * - PUBLIC_STATIC_PATHS  → listed in sitemap.xml
 * - PRIVATE_PATHS        → blocked in robots.txt, never in sitemap
 * - NOINDEX_PATHS        → public URL but noindex via metadata, never in sitemap
 * Adding a new static page.tsx? Put it in exactly one of these lists, or `npm run test` fails.
 * (Dynamic routes like /projects/[slug] and /blogs/[slug] come from the DB in sitemap.ts.)
 */
export const PUBLIC_STATIC_PATHS = [
  '/explore',
  '/compare',
  '/rera',
  '/loans',
  '/loans/apply',
  '/loans/affordability',
  '/loans/emi-calculator',
  '/loans/compare',
  '/loans/guides',
  '/blogs',
  '/about',
  '/faq',
  '/contact',
  '/privacy-policy',
  '/terms-and-conditions',
  '/cookies',
] as const

export const PRIVATE_PATHS = [
  '/admin',
  '/agent',
  '/api',
  '/auth',
  '/dashboard',
  '/shortlist',
  '/profile',
  '/account',
  '/saved',
  '/onboarding',
  '/brief',
  '/ai-chat',
  '/advisor',
  '/loans/applications',
] as const

export const NOINDEX_PATHS = ['/offline'] as const
