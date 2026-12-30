import { NextRequest, NextResponse } from 'next/server'
import { createStaticSupabaseClient } from '@/lib/supabase-server'
import { getRedis, isRedisConfigured } from '@/lib/redis'
import { noStore } from '@/lib/cache-control'

export const dynamic = 'force-dynamic'

const PROBE_TIMEOUT_MS = 2500

type CheckStatus = 'ok' | 'degraded' | 'unconfigured'

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Probe timed out')), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function checkDatabase(): Promise<{ status: CheckStatus; latencyMs: number }> {
  const start = Date.now()
  const supabase = createStaticSupabaseClient()
  if (!supabase) {
    return { status: 'unconfigured', latencyMs: Date.now() - start }
  }
  try {
    const { error } = await withTimeout(
      Promise.resolve(supabase.from('projects_public').select('id').limit(1)),
      PROBE_TIMEOUT_MS,
    )
    return { status: error ? 'degraded' : 'ok', latencyMs: Date.now() - start }
  } catch {
    return { status: 'degraded', latencyMs: Date.now() - start }
  }
}

async function checkRedis(): Promise<{ status: CheckStatus; latencyMs: number }> {
  const start = Date.now()
  if (!isRedisConfigured()) {
    return { status: 'unconfigured', latencyMs: Date.now() - start }
  }
  const redis = getRedis()
  if (!redis) {
    return { status: 'unconfigured', latencyMs: Date.now() - start }
  }
  try {
    await withTimeout(redis.ping(), PROBE_TIMEOUT_MS)
    return { status: 'ok', latencyMs: Date.now() - start }
  } catch {
    return { status: 'degraded', latencyMs: Date.now() - start }
  }
}

/**
 * GET /api/health/ready
 * Readiness probe (separate from liveness `/api/health`).
 * Checks database and Redis connectivity with strict timeouts.
 * Returns detailed check timings only when `x-health-check` matches `HEALTH_CHECK_TOKEN`.
 */
export async function GET(request: NextRequest) {
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()])

  const isProd = process.env.NODE_ENV === 'production'
  const dbReady = database.status === 'ok'
  const redisReady = redis.status === 'ok' || (!isProd && redis.status === 'unconfigured')
  const ready = dbReady && redisReady

  const healthToken = process.env.HEALTH_CHECK_TOKEN
  const includeDetails =
    Boolean(healthToken) && request.headers.get('x-health-check') === healthToken

  const body = includeDetails
    ? {
        ok: ready,
        status: ready ? 'ready' : 'degraded',
        ts: Date.now(),
        checks: { database, redis },
      }
    : {
        ok: ready,
        status: ready ? 'ready' : 'degraded',
      }

  return NextResponse.json(body, {
    status: ready ? 200 : 503,
    headers: noStore(),
  })
}
