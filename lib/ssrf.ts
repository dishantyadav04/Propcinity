/**
 * SSRF (Server-Side Request Forgery) protection for outbound server fetches.
 * Rejects non-HTTP(S) schemes, embedded credentials, localhost/internal hosts,
 * private/link-local/CGNAT IPv4 ranges, cloud metadata endpoints
 * (169.254.169.254), and private/loopback IPv6 ranges.
 */

export interface SafeUrlOptions {
  /** Allow plain `http:` in addition to `https:`. Default: `false` (HTTPS only). */
  allowHttp?: boolean
  /** Optional explicit hostname allowlist (exact match or `.suffix` match). */
  allowedHosts?: string[]
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
])

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa']

function parseIpv4(host: string): [number, number, number, number] | null {
  // Reject integer/hex/octal shorthand IPs (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return [127, 0, 0, 1]
  }
  const parts = host.split('.')
  if (parts.length !== 4) return null
  const octets: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    if (part.length > 1 && part.startsWith('0')) {
      // Octal notation like 0177.0.0.1 — treat as blocked
      return [127, 0, 0, 1]
    }
    const n = Number(part)
    if (n < 0 || n > 255) return null
    octets.push(n)
  }
  return [octets[0], octets[1], octets[2], octets[3]]
}

function isPrivateOrReservedIpv4([a, b]: [number, number, number, number]): boolean {
  if (a === 0) return true // 0.0.0.0/8 (this network)
  if (a === 10) return true // 10.0.0.0/8 (RFC 1918)
  if (a === 127) return true // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12 (RFC 1918)
  if (a === 192 && b === 168) return true // 192.168.0.0/16 (RFC 1918)
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 (CGNAT)
  if (a === 192 && b === 0) return true // 192.0.0.0/24 & 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19)) return true // 198.18.0.0/15 (benchmark)
  if (a >= 224) return true // multicast + reserved
  return false
}

function isPrivateOrReservedIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase()
  if (!host.includes(':')) return false

  if (host === '::' || host === '::1') return true
  if (host.startsWith('fc') || host.startsWith('fd')) return true // fc00::/7 ULA
  if (host.startsWith('fe8') || host.startsWith('fe9') || host.startsWith('fea') || host.startsWith('feb')) {
    return true // fe80::/10 link-local
  }
  if (host.startsWith('ff')) return true // multicast

  // IPv4-mapped IPv6 (e.g. ::ffff:169.254.169.254 or ::ffff:7f00:1)
  if (host.startsWith('::ffff:')) {
    const tail = host.slice('::ffff:'.length)
    const ipv4 = parseIpv4(tail)
    if (ipv4) return isPrivateOrReservedIpv4(ipv4)
    const hexParts = tail.split(':')
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16)
      const lo = parseInt(hexParts[1], 16)
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        return isPrivateOrReservedIpv4([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff])
      }
    }
    return true
  }

  return false
}

function matchesAllowlist(hostname: string, allowedHosts: string[]): boolean {
  return allowedHosts.some((entry) => {
    const normalized = entry.trim().toLowerCase()
    if (!normalized) return false
    if (normalized.startsWith('.')) {
      return hostname.endsWith(normalized) || hostname === normalized.slice(1)
    }
    return hostname === normalized
  })
}

/**
 * Validates that a URL is safe for server-side outbound `fetch()`.
 * Returns the parsed `URL` if safe, or `null` if blocked.
 */
export function parseSafeOutboundUrl(rawUrl: string, options: SafeUrlOptions = {}): URL | null {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return null
  }

  const allowedProtocols = options.allowHttp ? ['https:', 'http:'] : ['https:']
  if (!allowedProtocols.includes(parsed.protocol)) return null

  // Block embedded credentials (`https://user:pass@host`)
  if (parsed.username || parsed.password) return null

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '')
  if (!hostname) return null

  if (BLOCKED_HOSTNAMES.has(hostname)) return null
  if (BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) return null

  if (isPrivateOrReservedIpv6(hostname)) return null

  const ipv4 = parseIpv4(hostname)
  if (ipv4 && isPrivateOrReservedIpv4(ipv4)) return null

  if (options.allowedHosts && options.allowedHosts.length > 0) {
    if (!matchesAllowlist(hostname, options.allowedHosts)) return null
  }

  return parsed
}

export function isSafeOutboundUrl(rawUrl: string, options: SafeUrlOptions = {}): boolean {
  return parseSafeOutboundUrl(rawUrl, options) !== null
}
