/** Returns an app-internal path or the fallback. Rejects //host, /\host, dot-segment // bypasses, control chars, and absolute URLs. */
export function safeInternalPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next) return fallback
  // Reject ASCII control characters (e.g., \t, \r, \n) and backslashes, which browsers normalize into path separators.
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback
  if (!next.startsWith('/') || next.startsWith('//')) return fallback
  try {
    const u = new URL(next, 'http://internal.invalid')
    if (u.origin !== 'http://internal.invalid') return fallback
    // Re-check normalized pathname to block dot-segment tricks like "/.//evil.com" or "/..//evil.com" -> "//evil.com".
    if (!u.pathname.startsWith('/') || u.pathname.startsWith('//')) return fallback
    return u.pathname + u.search + u.hash
  } catch {
    return fallback
  }
}

/** Returns a sanitized http(s) URL string, or undefined if missing or using a disallowed scheme (e.g. javascript:, data:). */
export function safeHttpUrl(raw: string | null | undefined, fallback?: string): string | undefined {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  try {
    const u = new URL(trimmed)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return fallback
    return u.toString()
  } catch {
    return fallback
  }
}

