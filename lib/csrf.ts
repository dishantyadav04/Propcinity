/**
 * Defense-in-depth CSRF / same-origin validation for state-changing API requests.
 * Works alongside `SameSite=Strict` / `SameSite=Lax` cookies by rejecting
 * cross-site browser requests (`Sec-Fetch-Site: cross-site` or mismatched `Origin`).
 *
 * Non-browser/server-to-server callers that send neither `Origin` nor
 * `Sec-Fetch-Site` are allowed through so cron jobs and API clients keep working.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function isMutatingMethod(method: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase())
}

function normalizeHost(raw: string | null): string {
  if (!raw) return ''
  return raw.split(',')[0].trim().toLowerCase()
}

export function isSameOriginRequest(request: Request): boolean {
  if (!isMutatingMethod(request.method)) return true

  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase().trim()
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false
  }

  const origin = request.headers.get('origin')
  if (!origin) return true

  let originHost: string
  try {
    originHost = new URL(origin).host.toLowerCase()
  } catch {
    return false
  }

  const requestHost =
    normalizeHost(request.headers.get('x-forwarded-host')) ||
    normalizeHost(request.headers.get('host'))

  if (!requestHost) return false
  return originHost === requestHost
}
