import { createBrowserClient } from '@supabase/ssr'

const PLACEHOLDER_HOST_RE = /(^|\.)placeholder\.supabase\.co$|(^|\.)example\.(com|org|net)$|^your[-_]/i

function isValidSupabaseUrl(raw: string | undefined): raw is string {
  if (!raw) return false
  const trimmed = raw.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    if (PLACEHOLDER_HOST_RE.test(parsed.hostname)) return false
    return true
  } catch {
    return false
  }
}

function isValidSupabaseKey(raw: string | undefined): raw is string {
  if (!raw) return false
  const trimmed = raw.trim()
  return trimmed.length > 0 && !/^placeholder\b|^your[-_]/i.test(trimmed)
}

export function isBrowserSupabaseConfigured(): boolean {
  return (
    isValidSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    isValidSupabaseKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  )
}

/**
 * Returns a browser Supabase client, or null when env vars are missing/placeholders
 * (e.g. local dev without .env.local or headless Playwright runs).
 */
export function tryCreateClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!isValidSupabaseUrl(url) || !isValidSupabaseKey(key)) return null
  return createBrowserClient(url.trim(), key.trim())
}

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
