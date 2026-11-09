import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as OTPAuth from 'otpauth'

const state = vi.hoisted(() => {
  const flags = { redis: true }
  const used = new Set<string>()
  return {
    flags,
    used,
    getRedis: () => {
      if (!flags.redis) return null
      return {
        set: async (key: string, _value: string, opts?: { nx?: boolean }) => {
          if (opts?.nx && used.has(key)) return null
          used.add(key)
          return 'OK'
        },
      }
    },
  }
})

vi.mock('@/lib/redis', () => ({ getRedis: state.getRedis }))

import { verifyTotpCode, verifyTotpCodeOnce, verifySessionToken } from '@/lib/admin-auth'

const SECRET = 'JBSWY3DPEHPK3PXP'

function currentCode(secret = SECRET): string {
  return new OTPAuth.TOTP({
    issuer: 'Propcinity',
    label: 'Admin',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate()
}

describe('admin auth', () => {
  const originalEnv = process.env

  beforeEach(() => {
    process.env = { ...originalEnv, ADMIN_PASSWORD: 'correct-horse' }
    state.used.clear()
    state.flags.redis = true
  })

  afterEach(() => {
    process.env = originalEnv
    vi.unstubAllEnvs()
  })

  it('refuses TOTP when no secret is configured', () => {
    delete process.env.ADMIN_TOTP_SECRET
    vi.stubEnv('NODE_ENV', 'production')
    expect(verifyTotpCode('123456')).toBe(false)
  })

  it('rejects a reused TOTP code within the replay window', async () => {
    process.env.ADMIN_TOTP_SECRET = SECRET
    const code = currentCode()
    expect(await verifyTotpCodeOnce(code)).toBe(true)
    expect(await verifyTotpCodeOnce(code)).toBe(false)
  })

  it('returns false (not throws) for a malformed cookie signature', async () => {
    process.env.ADMIN_TOTP_SECRET = SECRET
    vi.stubEnv('NODE_ENV', 'production')
    await expect(verifySessionToken('abc.def.zzzz')).resolves.toBe(false)
    await expect(verifySessionToken('only-one-part')).resolves.toBe(false)
  })
})
