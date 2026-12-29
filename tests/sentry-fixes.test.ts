import { afterEach, describe, expect, it, vi } from 'vitest'

describe('Redis placeholder guard (lib/redis.ts)', () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL
    else process.env.UPSTASH_REDIS_REST_URL = originalUrl
    if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN
    else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken
    vi.resetModules()
  })

  it('treats placeholder.upstash.io and placeholder tokens as unconfigured', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://placeholder.upstash.io'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'placeholder-token'

    const { isRedisConfigured, getRedis } = await import('@/lib/redis')
    expect(isRedisConfigured()).toBe(false)
    expect(getRedis()).toBeNull()
  })

  it('treats missing or invalid URLs as unconfigured', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'not-a-url'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'real-looking-token'

    const { isRedisConfigured, getRedis } = await import('@/lib/redis')
    expect(isRedisConfigured()).toBe(false)
    expect(getRedis()).toBeNull()
  })

  it('recognizes a real Upstash REST URL and token as configured', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://trusting-prawn-118468.upstash.io'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'AX1234567890realToken'

    const { isRedisConfigured } = await import('@/lib/redis')
    expect(isRedisConfigured()).toBe(true)
  })
})

describe('Browser Supabase env guard (lib/supabase.ts)', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey
    vi.resetModules()
  })

  it('returns null from tryCreateClient when env vars are missing or placeholders', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    let mod = await import('@/lib/supabase')
    expect(mod.isBrowserSupabaseConfigured()).toBe(false)
    expect(mod.tryCreateClient()).toBeNull()

    vi.resetModules()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://placeholder.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'placeholder-key'

    mod = await import('@/lib/supabase')
    expect(mod.isBrowserSupabaseConfigured()).toBe(false)
    expect(mod.tryCreateClient()).toBeNull()
  })
})
