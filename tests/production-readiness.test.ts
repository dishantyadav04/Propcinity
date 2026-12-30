import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const redisState = vi.hoisted(() => {
  const store = new Map<string, { value: unknown; opts?: Record<string, unknown> }>()
  const flags = { enabled: true, pingOk: true }
  return {
    store,
    flags,
    getRedis: () => {
      if (!flags.enabled) return null
      return {
        get: async (key: string) => store.get(key)?.value ?? null,
        set: async (key: string, value: unknown, opts?: { nx?: boolean; ex?: number; px?: number }) => {
          if (opts?.nx && store.has(key)) return null
          store.set(key, { value, opts })
          return 'OK'
        },
        del: async (...keys: string[]) => {
          for (const k of keys) store.delete(k)
        },
        ping: async () => {
          if (!flags.pingOk) throw new Error('redis down')
          return 'PONG'
        },
        scan: async (_cursor: string | number, opts?: { match?: string }) => {
          const prefix = opts?.match?.endsWith('*') ? opts.match.slice(0, -1) : (opts?.match ?? '')
          const matched = [...store.keys()].filter((k) => k.startsWith(prefix))
          return ['0', matched] as [string, string[]]
        },
      }
    },
    isRedisConfigured: () => flags.enabled,
  }
})

const dbState = vi.hoisted(() => ({
  ok: true,
}))

vi.mock('@/lib/redis', () => ({
  getRedis: redisState.getRedis,
  isRedisConfigured: redisState.isRedisConfigured,
}))

vi.mock('@/lib/supabase-server', () => ({
  createStaticSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        limit: async () => (dbState.ok ? { data: [{ id: '1' }], error: null } : { data: null, error: { message: 'db err' } }),
      }),
    }),
  }),
}))

import { generateWeakEtag, isEtagMatch, jsonWithEtag } from '@/lib/http-etag'
import { isSafeOutboundUrl, parseSafeOutboundUrl } from '@/lib/ssrf'
import { verifyCronAuthorization } from '@/lib/cron-auth'
import { isSameOriginRequest } from '@/lib/csrf'
import { CircuitBreaker, CircuitOpenError, withRetry } from '@/lib/resilience'
import { withIdempotency } from '@/lib/idempotency'
import { redactValue } from '@/lib/logger'
import { getAllFeatureFlags, isFeatureEnabled } from '@/lib/feature-flags'
import { cached, invalidateCache } from '@/lib/server-cache'
import { GET as readyGet } from '@/app/api/health/ready/route'

beforeEach(() => {
  redisState.store.clear()
  redisState.flags.enabled = true
  redisState.flags.pingOk = true
  dbState.ok = true
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('ETag helper (lib/http-etag.ts)', () => {
  it('returns 200 with ETag and 304 when If-None-Match matches', async () => {
    const payload = { items: [1, 2, 3] }
    const req1 = new Request('https://propcinity.in/api/projects')
    const res1 = jsonWithEtag(req1, payload, { headers: { 'Cache-Control': 'public, s-maxage=120' } })

    expect(res1.status).toBe(200)
    const etag = res1.headers.get('etag')
    expect(etag).toBe(generateWeakEtag(JSON.stringify(payload)))
    expect(await res1.json()).toEqual(payload)

    const req2 = new Request('https://propcinity.in/api/projects', {
      headers: { 'if-none-match': etag! },
    })
    const res2 = jsonWithEtag(req2, payload, { headers: { 'Cache-Control': 'public, s-maxage=120' } })
    expect(res2.status).toBe(304)
    expect(res2.headers.get('etag')).toBe(etag)
    expect(res2.headers.get('cache-control')).toBe('public, s-maxage=120')
  })

  it('supports wildcard and comma-separated weak ETags', () => {
    const etag = 'W/"abcdef1234567890abcd"'
    expect(isEtagMatch('*', etag)).toBe(true)
    expect(isEtagMatch('"other", "abcdef1234567890abcd"', etag)).toBe(true)
    expect(isEtagMatch('"different"', etag)).toBe(false)
  })
})

describe('SSRF guard (lib/ssrf.ts)', () => {
  it('blocks private IPs, cloud metadata, localhost, credentials, and non-HTTPS schemes', () => {
    const blocked = [
      'http://api.example.com/data',
      'file:///etc/passwd',
      'https://user:pass@api.example.com',
      'https://localhost/admin',
      'https://service.internal/v1',
      'https://127.0.0.1/secret',
      'https://10.0.0.5/internal',
      'https://172.16.0.1/internal',
      'https://192.168.1.1/router',
      'https://169.254.169.254/latest/meta-data/',
      'https://[::1]/loopback',
      'https://[::ffff:169.254.169.254]/meta',
      'https://2130706433/',
      'https://0177.0.0.1/',
    ]
    for (const url of blocked) {
      expect(isSafeOutboundUrl(url), `expected blocked: ${url}`).toBe(false)
    }
  })

  it('allows public HTTPS URLs and respects optional host allowlists', () => {
    expect(isSafeOutboundUrl('https://api.maharera-vendor.in/v1/projects')).toBe(true)
    expect(
      parseSafeOutboundUrl('https://api.maharera-vendor.in/v1', {
        allowedHosts: ['.maharera-vendor.in'],
      }),
    ).not.toBeNull()
    expect(
      parseSafeOutboundUrl('https://evil.example.com/v1', {
        allowedHosts: ['.maharera-vendor.in'],
      }),
    ).toBeNull()
  })
})

describe('Constant-time cron auth (lib/cron-auth.ts)', () => {
  it('validates exact Bearer secret and rejects mismatches', () => {
    expect(verifyCronAuthorization('Bearer s3cr3t-value', 's3cr3t-value')).toBe(true)
    expect(verifyCronAuthorization('Bearer wrong', 's3cr3t-value')).toBe(false)
    expect(verifyCronAuthorization('s3cr3t-value', 's3cr3t-value')).toBe(false)
    expect(verifyCronAuthorization(null, 's3cr3t-value')).toBe(false)
    expect(verifyCronAuthorization('Bearer s3cr3t-value', '')).toBe(false)
  })
})

describe('Same-origin CSRF guard (lib/csrf.ts)', () => {
  it('allows safe methods and same-origin mutations; blocks cross-site browser requests', () => {
    expect(
      isSameOriginRequest(new Request('https://admin.propcinity.in/api/admin/leads', { method: 'GET' })),
    ).toBe(true)

    expect(
      isSameOriginRequest(
        new Request('https://admin.propcinity.in/api/admin/leads', {
          method: 'POST',
          headers: {
            host: 'admin.propcinity.in',
            origin: 'https://admin.propcinity.in',
            'sec-fetch-site': 'same-origin',
          },
        }),
      ),
    ).toBe(true)

    expect(
      isSameOriginRequest(
        new Request('https://admin.propcinity.in/api/admin/leads', {
          method: 'POST',
          headers: {
            host: 'admin.propcinity.in',
            origin: 'https://evil.example.com',
            'sec-fetch-site': 'cross-site',
          },
        }),
      ),
    ).toBe(false)

    // Non-browser client without Origin or Sec-Fetch-Site is permitted
    expect(
      isSameOriginRequest(
        new Request('https://admin.propcinity.in/api/admin/leads', {
          method: 'POST',
          headers: { host: 'admin.propcinity.in' },
        }),
      ),
    ).toBe(true)
  })
})

describe('Resilience primitives (lib/resilience.ts)', () => {
  it('retries transient errors and stops immediately on non-transient 4xx errors', async () => {
    let attempts = 0
    const value = await withRetry(
      async () => {
        attempts++
        if (attempts < 3) {
          const err = new Error('temporary') as Error & { status: number }
          err.status = 503
          throw err
        }
        return 'ok'
      },
      { maxAttempts: 3, sleep: async () => {} },
    )
    expect(value).toBe('ok')
    expect(attempts).toBe(3)

    let badAttempts = 0
    await expect(
      withRetry(
        async () => {
          badAttempts++
          const err = new Error('bad request') as Error & { status: number }
          err.status = 400
          throw err
        },
        { maxAttempts: 3, sleep: async () => {} },
      ),
    ).rejects.toThrow('bad request')
    expect(badAttempts).toBe(1)
  })

  it('transitions CircuitBreaker from closed -> open -> half_open -> closed', async () => {
    let clock = 1000
    const breaker = new CircuitBreaker('test', {
      failureThreshold: 2,
      resetTimeoutMs: 5000,
      now: () => clock,
    })

    await expect(breaker.execute(async () => { throw new Error('fail 1') })).rejects.toThrow()
    expect(breaker.getState()).toBe('closed')

    await expect(breaker.execute(async () => { throw new Error('fail 2') })).rejects.toThrow()
    expect(breaker.getState()).toBe('open')

    await expect(breaker.execute(async () => 'never')).rejects.toBeInstanceOf(CircuitOpenError)

    clock += 5000
    expect(breaker.getState()).toBe('half_open')
    expect(await breaker.execute(async () => 'recovered')).toBe('recovered')
    expect(breaker.getState()).toBe('closed')
  })
})

describe('Idempotency guard (lib/idempotency.ts)', () => {
  it('replays deterministic responses and rejects payload mismatch with 409', async () => {
    let executions = 0
    const run = (key: string, payload: Record<string, unknown>) =>
      withIdempotency(
        new Request('https://propcinity.in/api/contact', {
          method: 'POST',
          headers: { 'idempotency-key': key },
        }),
        { scope: 'contact', payload },
        async () => {
          executions++
          return NextResponse.json({ ok: true, count: executions }, { status: 201 })
        },
      )

    const first = await run('req-key-12345678', { message: 'hello' })
    expect(first.status).toBe(201)
    expect(await first.json()).toEqual({ ok: true, count: 1 })

    const replay = await run('req-key-12345678', { message: 'hello' })
    expect(replay.status).toBe(201)
    expect(replay.headers.get('x-idempotent-replayed')).toBe('true')
    expect(await replay.json()).toEqual({ ok: true, count: 1 })
    expect(executions).toBe(1)

    const conflict = await run('req-key-12345678', { message: 'different' })
    expect(conflict.status).toBe(409)
  })

  it('does not cache 500 errors so callers can retry safely', async () => {
    let calls = 0
    const req = new Request('https://propcinity.in/api/contact', {
      method: 'POST',
      headers: { 'idempotency-key': 'retry-500-key-01' },
    })

    const r1 = await withIdempotency(req, { scope: 'contact', payload: { a: 1 } }, async () => {
      calls++
      return NextResponse.json({ error: 'temporary' }, { status: 500 })
    })
    expect(r1.status).toBe(500)

    const r2 = await withIdempotency(req, { scope: 'contact', payload: { a: 1 } }, async () => {
      calls++
      return NextResponse.json({ ok: true }, { status: 200 })
    })
    expect(r2.status).toBe(200)
    expect(calls).toBe(2)
  })
})

describe('Structured logger redaction (lib/logger.ts)', () => {
  it('redacts sensitive keys and inline bearer/JWT tokens recursively', () => {
    const out = redactValue({
      route: '/api/leads',
      phone: '9876543210',
      nested: { password: 'secret', email: 'buyer@example.com' },
      note: 'Authorization: Bearer my-secret-token-123',
      jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturevalue12345',
    }) as Record<string, unknown>

    expect(out.route).toBe('/api/leads')
    expect(out.phone).toBe('[REDACTED]')
    expect(out.nested).toEqual({ password: '[REDACTED]', email: '[REDACTED]' })
    expect(out.note).toBe('Authorization: Bearer [REDACTED]')
    expect(out.jwt).toBe('[REDACTED]')
  })
})

describe('Feature flags (lib/feature-flags.ts)', () => {
  it('evaluates defaults and env override precedence', () => {
    expect(isFeatureEnabled('ai_assistant', {})).toBe(true)
    expect(isFeatureEnabled('ai_assistant', { NEXT_PUBLIC_FF_AI_ASSISTANT: 'false' })).toBe(false)
    expect(
      isFeatureEnabled('ai_assistant', {
        NEXT_PUBLIC_FF_AI_ASSISTANT: 'false',
        FF_AI_ASSISTANT: 'true',
      }),
    ).toBe(true)
    expect(getAllFeatureFlags({}).live_rera_lookup).toBe(true)
  })
})

describe('Server cache TTL + SCAN invalidation (lib/server-cache.ts)', () => {
  it('writes bounded px TTL to Redis and invalidates via SCAN', async () => {
    await cached('projects:list:test', 60_000, async () => ['p1'], {
      staleWhileRevalidateMs: 60_000,
    })
    const stored = redisState.store.get('projects:list:test')
    expect(stored?.opts?.px).toBeGreaterThan(60_000)

    await invalidateCache('projects:list:*')
    expect(redisState.store.has('projects:list:test')).toBe(false)
  })
})

describe('Readiness probe (/api/health/ready)', () => {
  it('returns 200 when dependencies are healthy and hides details without token', async () => {
    const res = await readyGet(new NextRequest('https://propcinity.in/api/health/ready'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, status: 'ready' })
  })

  it('returns 503 when DB is degraded and reveals checks when authorized', async () => {
    dbState.ok = false
    vi.stubEnv('HEALTH_CHECK_TOKEN', 'probe-secret')
    const res = await readyGet(
      new NextRequest('https://propcinity.in/api/health/ready', {
        headers: { 'x-health-check': 'probe-secret' },
      }),
    )
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.ok).toBe(false)
    expect(body.checks.database.status).toBe('degraded')
  })
})
