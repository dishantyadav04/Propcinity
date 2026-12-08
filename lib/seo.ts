const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

export function canonicalUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return normalizedPath === '/' ? BASE_URL : `${BASE_URL}${normalizedPath}`
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export const PUBLIC_STATIC_PATHS = [
  '/how-it-works',
  '/services',
  '/trust',
  '/tools',
  '/guides',
  '/advisors',
  '/explore',
  '/compare',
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
  '/advisor',
  '/api',
  '/auth',
  '/case',
  '/dashboard',
  '/profile',
  '/saved',
  '/onboarding',
  '/start',
  '/ai-chat',
] as const

export const NOINDEX_PATHS = [
  '/offline',
  '/shortlist',
  '/shortlist/all',
  '/decision-room',
] as const
