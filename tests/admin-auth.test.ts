import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as OTPAuth from 'otpauth'

const state = vi.hoisted(() => {
  const flags = { redis: true }
  const kv = new Map<string, string>()
  const sets = new Map<string, Set<string>>()
  const adminRow = {
    current: null as Record<string, unknown> | null,
  }
  return {
    flags,
    kv,
    sets,
    adminRow,
    getRedis: () => {
      if (!flags.redis) return null
      return {
        get: async (key: string) => kv.get(key) ?? null,
        set: async (key: string, value: string, opts?: { nx?: boolean }) => {
          if (opts?.nx && kv.has(key)) return null
          kv.set(key, value)
          return 'OK'
        },
        del: async (key: string) => {
          kv.delete(key)
          sets.delete(key)
          return 1
        },
        sadd: async (key: string, member: string) => {
          if (!sets.has(key)) sets.set(key, new Set())
          sets.get(key)!.add(member)
          return 1
        },
        srem: async (key: string, member: string) => {
          sets.get(key)?.delete(member)
          return 1
        },
        smembers: async (key: string) => [...(sets.get(key) ?? [])],
        expire: async () => 1,
      }
    },
    createAdminSupabaseClient: () => ({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: adminRow.current, error: null }),
          }),
        }),
      }),
    }),
  }
})

vi.mock('@/lib/redis', () => ({ getRedis: state.getRedis }))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: state.createAdminSupabaseClient,
}))

import {
  ADMIN_COOKIE_NAME,
  decryptAdminTotpSecret,
  encryptAdminTotpSecret,
  generateAdminRecoveryCodes,
  generateAdminUserSessionToken,
  generateSessionToken,
  hashAdminPassword,
  hashAdminRecoveryCode,
  parseAdminSessionSignature,
  requireAdminSession,
  revokeAllAdminSessions,
  storeSessionToken,
  validateAdminPasswordStrength,
  verifyAdminPassword,
  verifyAdminUserTotpCodeOnce,
  verifySessionToken,
  verifyTotpCode,
  verifyTotpCodeOnce,
} from '@/lib/admin-auth'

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
    process.env = {
      ...originalEnv,
      ADMIN_PASSWORD: 'correct-horse',
      ADMIN_SESSION_SECRET: 'dedicated-signing-secret-different-from-password',
      ADMIN_TOTP_ENCRYPTION_KEY: 'a'.repeat(64),
    }
    state.kv.clear()
    state.sets.clear()
    state.flags.redis = true
    state.adminRow.current = null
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

  it('decouples HMAC signing key from ADMIN_PASSWORD when ADMIN_SESSION_SECRET is set', () => {
    const token = generateSessionToken()
    process.env.ADMIN_PASSWORD = 'rotated-password-should-not-invalidate-secret'
    expect(parseAdminSessionSignature(token)).not.toBeNull()

    process.env.ADMIN_SESSION_SECRET = 'different-signing-secret'
    expect(parseAdminSessionSignature(token)).toBeNull()
  })

  it('hashes and verifies per-admin scrypt passwords and enforces password strength', () => {
    expect(validateAdminPasswordStrength('short')).not.toBeNull()
    expect(validateAdminPasswordStrength('StrongPass1234')).toBeNull()

    const hashed = hashAdminPassword('StrongPass1234')
    expect(hashed.startsWith('scrypt$')).toBe(true)
    expect(verifyAdminPassword('StrongPass1234', hashed)).toBe(true)
    expect(verifyAdminPassword('WrongPass1234', hashed)).toBe(false)
  })

  it('encrypts/decrypts per-admin TOTP secrets with AES-256-GCM and blocks replay', async () => {
    const encrypted = encryptAdminTotpSecret(SECRET)
    expect(encrypted.startsWith('v1:')).toBe(true)
    expect(decryptAdminTotpSecret(encrypted)).toBe(SECRET)

    const code = currentCode(SECRET)
    expect(await verifyAdminUserTotpCodeOnce('admin-1', SECRET, code)).toBe(true)
    expect(await verifyAdminUserTotpCodeOnce('admin-1', SECRET, code)).toBe(false)
  })

  it('generates distinct single-use recovery codes with deterministic normalized hashes', () => {
    const codes = generateAdminRecoveryCodes(8)
    expect(codes).toHaveLength(8)
    expect(hashAdminRecoveryCode('admin-1', codes[0])).toBe(
      hashAdminRecoveryCode('admin-1', codes[0].toLowerCase().replace('-', ' ')),
    )
  })

  it('enforces RBAC roles, session_version, and instant kill-switch on v2 per-admin sessions', async () => {
    state.adminRow.current = {
      id: 'admin-42',
      name: 'Priya Admin',
      email: 'priya@propcinity.in',
      role: 'editor',
      is_active: true,
      session_version: 2,
      totp_enabled: true,
    }

    const { token } = generateAdminUserSessionToken({
      adminId: 'admin-42',
      sessionVersion: 2,
      role: 'editor',
    })
    expect(await storeSessionToken(token)).toBe(true)

    const req = new Request('https://admin.propcinity.in/api/admin/projects', {
      headers: { cookie: `${ADMIN_COOKIE_NAME}=${token}` },
    })

    const editorSession = await requireAdminSession(req, ['super_admin', 'editor'])
    expect(editorSession?.id).toBe('admin-42')
    expect(editorSession?.role).toBe('editor')
    expect(editorSession?.isLegacy).toBe(false)

    // Role restriction denies editor when super_admin is required
    expect(await requireAdminSession(req, ['super_admin'])).toBeNull()

    // Instant kill-switch revokes all Redis sessions for this admin
    await revokeAllAdminSessions('admin-42')
    expect(await requireAdminSession(req)).toBeNull()
  })
})
