// lib/admin-host.ts
// Edge- and browser-safe host/origin helpers for the dedicated admin subdomain
// (admin.propcinity.in in production, admin.localhost:3000 in local dev).

const DEFAULT_PUBLIC_ORIGIN = 'https://propcinity.in'
const DEFAULT_ADMIN_ORIGIN = 'https://admin.propcinity.in'

function normalizeOrigin(raw: string | undefined, fallback: string): string {
  const value = (raw || '').trim()
  if (!value) return fallback
  try {
    return new URL(value).origin
  } catch {
    return fallback
  }
}

export function getPublicSiteOrigin(): string {
  return normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL, DEFAULT_PUBLIC_ORIGIN)
}

export function getAdminOrigin(): string {
  return normalizeOrigin(process.env.NEXT_PUBLIC_ADMIN_URL, DEFAULT_ADMIN_ORIGIN)
}

export function getAdminHostname(): string {
  return new URL(getAdminOrigin()).hostname.toLowerCase()
}

/** Strips port (and comma-separated proxy hops) and lowercases a Host header value. */
export function extractHostname(hostHeader: string | null | undefined): string {
  if (!hostHeader) return ''
  const first = hostHeader.split(',')[0]?.trim().toLowerCase() ?? ''
  if (!first) return ''
  if (first.startsWith('[')) {
    const end = first.indexOf(']')
    return end > 0 ? first.slice(1, end) : first
  }
  return first.replace(/:\d+$/, '')
}

/**
 * Returns true when the Host header targets the dedicated admin subdomain:
 * - Configured admin hostname (defaults to `admin.propcinity.in`)
 * - Local development subdomain (`admin.localhost`)
 */
export function isAdminHost(hostHeader: string | null | undefined): boolean {
  const hostname = extractHostname(hostHeader)
  if (!hostname) return false
  return hostname === getAdminHostname() || hostname === 'admin.localhost'
}

/**
 * Builds an absolute URL to the public consumer site.
 * Used inside admin pages (running on admin.propcinity.in) for "View live site",
 * live project links, and live blog links so they never stay on the admin host.
 */
export function publicSiteUrl(path = '/'): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${getPublicSiteOrigin()}${normalizedPath}`
}
