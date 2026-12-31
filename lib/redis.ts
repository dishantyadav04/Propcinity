import { Redis } from '@upstash/redis'
import { logger } from '@/lib/logger'

let _redis: Redis | null = null
let _warnedMissingConfig = false

const PLACEHOLDER_HOST_RE = /(^|\.)placeholder\.upstash\.io$|(^|\.)example\.(com|org|net)$|^your[-_]/i

function isValidRedisUrl(raw: string | undefined): raw is string {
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

function isValidRedisToken(raw: string | undefined): raw is string {
  if (!raw) return false
  const trimmed = raw.trim()
  if (!trimmed) return false
  return !/^placeholder\b|^your[-_]/i.test(trimmed)
}

export function isRedisConfigured(): boolean {
  return (
    isValidRedisUrl(process.env.UPSTASH_REDIS_REST_URL) &&
    isValidRedisToken(process.env.UPSTASH_REDIS_REST_TOKEN)
  )
}

export function getRedis(): Redis | null {
  if (_redis) return _redis
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!isValidRedisUrl(url) || !isValidRedisToken(token)) {
    // Log once per cold start, not once per call — this runs on every
    // cache-aside read otherwise and would flood the logs.
    if (!_warnedMissingConfig) {
      _warnedMissingConfig = true
      logger.warn('[redis] UPSTASH_REDIS_REST_URL/TOKEN not set or placeholder — server-cache, nearby-place cache, and admin session revocation are all running without Redis. This fails open (slower, not insecure) but silently, so verify this is intentional for this environment.')
    }
    return null
  }
  _redis = new Redis({ url: url.trim(), token: token.trim() })
  return _redis
}
