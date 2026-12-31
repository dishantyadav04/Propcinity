// Upstash Redis cache for AI Chat responses
// Prevents paying for duplicate questions
// Falls back to null (cache miss) if Redis is unavailable

import { getRedis } from '@/lib/redis'
import { createHash } from 'crypto'
import { logger } from '@/lib/logger'

interface CacheEntry {
  answer: string;
  provider: string;
  ts: number;
}

const CACHE_TTL = 30 * 60 * 1000 // 30 minutes

export async function getChatCache(key: string): Promise<CacheEntry | null> {
  try {
    const redis = getRedis()
    if (!redis) return null
    const entry = await redis.get<CacheEntry>(key)
    if (!entry) return null
    return entry
  } catch (err) {
    logger.warn('[chat-cache] Redis get failed:', { detail: err })
    return null
  }
}

export async function setChatCache(key: string, answer: string, provider: string): Promise<void> {
  try {
    const redis = getRedis()
    if (!redis) return
    await redis.set(key, { answer, provider, ts: Date.now() }, { px: CACHE_TTL })
  } catch (err) {
    logger.warn('[chat-cache] Redis set failed:', { detail: err })
  }
}

export function makeCacheKey(
  question: string,
  projectId?: string,
  userId?: string,
  extra?: unknown // pass userContext + compareProjectIds so different contexts don't collide
): string {
  const base = JSON.stringify({
    q: question.toLowerCase().trim(),
    p: projectId || 'general',
    u: userId || 'guest',
    x: extra ?? null,
  })
  return `chat_${createHash('sha256').update(base).digest('hex').slice(0, 32)}`
}
