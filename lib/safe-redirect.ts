/** Returns an app-internal path or the fallback. Rejects //host, /\host, absolute URLs. */
export function safeInternalPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next) return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  try {
    const u = new URL(next, 'http://internal.invalid')
    if (u.origin !== 'http://internal.invalid') return fallback
    return u.pathname + u.search + u.hash
  } catch {
    return fallback
  }
}
