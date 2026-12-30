import { createHash } from 'crypto'
import { NextResponse } from 'next/server'
import { getRedis } from '@/lib/redis'
import { noStore } from '@/lib/cache-control'

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_\-:.]{8,128}$/
const DEFAULT_TTL_SEC = 60 * 60 * 24 // 24 hours
const IN_FLIGHT_LOCK_TTL_SEC = 30 // 30 seconds

type StoredIdempotencyRecord =
  | { state: 'in_flight'; requestHash: string }
  | { state: 'completed'; requestHash: string; status: number; body: unknown }

function hashPayload(payload: unknown): string {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload ?? null)
  return createHash('sha256').update(serialized).digest('hex').slice(0, 32)
}

export function readIdempotencyKey(request: Request): string | null {
  const raw = request.headers.get('idempotency-key') ?? request.headers.get('x-idempotency-key')
  if (!raw) return null
  const trimmed = raw.trim()
  return IDEMPOTENCY_KEY_RE.test(trimmed) ? trimmed : null
}

/**
 * Wraps a mutating API handler with Redis-backed idempotency when the caller
 * provides an `Idempotency-Key` header.
 *
 * - No `Idempotency-Key` header (or Redis unavailable): executes handler normally.
 * - Same key + same request payload: replays the cached status & JSON body with
 *   `X-Idempotent-Replayed: true`.
 * - Same key + different request payload: returns `409 Conflict` to prevent
 *   accidental key reuse across distinct requests.
 * - Same key still executing concurrently: returns `409 Conflict`.
 * - 5xx responses are NOT cached so callers can safely retry transient failures.
 */
export async function withIdempotency(
  request: Request,
  options: {
    scope: string
    payload: unknown
    ttlSeconds?: number
  },
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const key = readIdempotencyKey(request)
  if (!key) return handler()

  const redis = getRedis()
  if (!redis) return handler()

  const redisKey = `idem:${options.scope}:${key}`
  const requestHash = hashPayload(options.payload)
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SEC

  try {
    const existing = (await redis.get(redisKey)) as StoredIdempotencyRecord | null
    if (existing) {
      if (existing.requestHash !== requestHash) {
        return NextResponse.json(
          { error: 'Idempotency-Key was already used with a different request payload.' },
          { status: 409, headers: noStore() },
        )
      }
      if (existing.state === 'in_flight') {
        return NextResponse.json(
          { error: 'A request with this Idempotency-Key is already in progress.' },
          { status: 409, headers: noStore() },
        )
      }
      return NextResponse.json(existing.body, {
        status: existing.status,
        headers: {
          ...noStore(),
          'X-Idempotent-Replayed': 'true',
        },
      })
    }

    const acquired = await redis.set(
      redisKey,
      { state: 'in_flight', requestHash } satisfies StoredIdempotencyRecord,
      { nx: true, ex: IN_FLIGHT_LOCK_TTL_SEC },
    )
    if (acquired !== 'OK') {
      return NextResponse.json(
        { error: 'A request with this Idempotency-Key is already in progress.' },
        { status: 409, headers: noStore() },
      )
    }
  } catch {
    // Redis failure must not block legitimate user submissions
    return handler()
  }

  let response: NextResponse
  try {
    response = await handler()
  } catch (err) {
    try {
      await redis.del(redisKey)
    } catch {}
    throw err
  }

  // Only cache deterministic outcomes (< 500); release lock on 5xx so client can retry.
  try {
    if (response.status >= 500) {
      await redis.del(redisKey)
    } else {
      const cloned = response.clone()
      const body = await cloned.json().catch(() => null)
      if (body !== null) {
        await redis.set(
          redisKey,
          {
            state: 'completed',
            requestHash,
            status: response.status,
            body,
          } satisfies StoredIdempotencyRecord,
          { ex: ttlSeconds },
        )
      } else {
        await redis.del(redisKey)
      }
    }
  } catch {
    // Best-effort cache write
  }

  return response
}
