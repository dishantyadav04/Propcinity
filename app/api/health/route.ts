import { createHash, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { isRedisConfigured } from '@/lib/redis'

function matchesHealthToken(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false
  return timingSafeEqual(
    createHash('sha256').update(provided).digest(),
    createHash('sha256').update(expected).digest(),
  )
}

export async function GET(request: NextRequest) {
  const healthToken = process.env.HEALTH_CHECK_TOKEN
  if (matchesHealthToken(request.headers.get('x-health-check'), healthToken)) {
    return NextResponse.json({
      ok: true,
      ts: Date.now(),
      redisConfigured: isRedisConfigured(),
    })
  }
  return NextResponse.json({ ok: true })
}
