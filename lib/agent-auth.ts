// lib/agent-auth.ts
// Node-runtime security core for agent.propcinity.in:
// - scrypt password hashing
// - AES-256-GCM encryption at rest for per-agent TOTP secrets
// - RFC 6238 TOTP generation & replay-protected verification (via Upstash Redis)
// - Single-use SHA-256 recovery codes
// - Invite tokens (48h TTL, single-use, stored hashed)
// - HMAC-SHA256 sessions backed by Redis with instant per-agent revocation

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'crypto'
import type { NextRequest } from 'next/server'
import * as OTPAuth from 'otpauth'
import { getRedis } from '@/lib/redis'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

export const AGENT_COOKIE_NAME = 'agent_session'
export const AGENT_PRE_AUTH_COOKIE = 'agent_pre_auth'
export const AGENT_SESSION_MAX_AGE = 60 * 60 * 24 // 24 hours
export const AGENT_PRE_AUTH_MAX_AGE = 60 * 5 // 5 minutes
export const AGENT_INVITE_TTL_MS = 1000 * 60 * 60 * 48 // 48 hours
export const AGENT_TOTP_ENROLL_TTL_SEC = 60 * 15 // 15 minutes

export type AgentVertical = 'loan' | 'property'
export type AgentVisibilityScope = 'assigned_only' | 'team_pool'
export type AgentPortalStatus = 'uninvited' | 'invited' | 'active' | 'locked'

export interface AgentRecord {
  id: string
  name: string
  email: string | null
  phone: string | null
  is_active: boolean
  can_access_loan: boolean
  can_access_property: boolean
  visibility_scope: AgentVisibilityScope
  portal_status: AgentPortalStatus
  totp_enabled: boolean
  totp_enabled_at: string | null
  totp_secret_encrypted: string | null
  password_hash: string | null
  session_version: number
  last_login_at: string | null
}

export interface AuthenticatedAgent {
  id: string
  name: string
  email: string
  phone: string | null
  canAccessLoan: boolean
  canAccessProperty: boolean
  visibilityScope: AgentVisibilityScope
  sessionVersion: number
  tokenId: string
}

// ── Secret Key Derivation ──────────────────────────────────────

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function getSessionSecret(): string {
  if (process.env.AGENT_SESSION_SECRET) {
    return process.env.AGENT_SESSION_SECRET
  }
  if (process.env.NODE_ENV !== 'production' && process.env.ADMIN_PASSWORD) {
    return `dev-agent-session:${process.env.ADMIN_PASSWORD}`
  }
  throw new Error('AGENT_SESSION_SECRET environment variable is not set')
}

function getSessionSigningKey(): Buffer {
  return Buffer.from(sha256Hex(getSessionSecret()), 'hex')
}

function getTotpEncryptionKey(): Buffer {
  const raw = process.env.AGENT_TOTP_ENCRYPTION_KEY
  if (raw) {
    if (/^[0-9a-f]{64}$/i.test(raw.trim())) {
      return Buffer.from(raw.trim(), 'hex')
    }
    return createHash('sha256').update(raw).digest()
  }
  if (process.env.NODE_ENV !== 'production' && process.env.ADMIN_PASSWORD) {
    return createHash('sha256').update(`dev-agent-totp:${process.env.ADMIN_PASSWORD}`).digest()
  }
  throw new Error('AGENT_TOTP_ENCRYPTION_KEY environment variable is not set')
}

export function isAgentCryptoConfigured(): boolean {
  if (process.env.NODE_ENV !== 'production') {
    return Boolean(
      (process.env.AGENT_SESSION_SECRET || process.env.ADMIN_PASSWORD) &&
        (process.env.AGENT_TOTP_ENCRYPTION_KEY || process.env.ADMIN_PASSWORD),
    )
  }
  return Boolean(process.env.AGENT_SESSION_SECRET && process.env.AGENT_TOTP_ENCRYPTION_KEY)
}

// ── Password Policy & scrypt Hashing ───────────────────────────

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64

export function validateAgentPasswordStrength(password: string): string | null {
  if (password.length < 12) return 'Password must be at least 12 characters long.'
  if (password.length > 128) return 'Password must be 128 characters or fewer.'
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return 'Password must include both uppercase and lowercase letters.'
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.'
  }
  return null
}

export function hashAgentPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  }).toString('hex')
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`
}

export function verifyAgentPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false
  const parts = storedHash.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false

  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  const salt = parts[4]
  const expectedHex = parts[5]

  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false
  }

  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex')
    const derivedBuf = scryptSync(password, salt, expectedBuf.length, { N, r, p })
    if (derivedBuf.length !== expectedBuf.length) return false
    return timingSafeEqual(derivedBuf, expectedBuf)
  } catch {
    return false
  }
}

// ── AES-256-GCM Encryption for TOTP Secrets ────────────────────

export function encryptTotpSecret(plainBase32: string): string {
  const key = getTotpEncryptionKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plainBase32, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

export function decryptTotpSecret(ciphertext: string): string {
  const parts = ciphertext.split(':')
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted TOTP secret format')
  }
  const key = getTotpEncryptionKey()
  const iv = Buffer.from(parts[1], 'hex')
  const authTag = Buffer.from(parts[2], 'hex')
  const data = Buffer.from(parts[3], 'hex')

  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()])
  return decrypted.toString('utf8')
}

// ── Per-Agent TOTP (RFC 6238) ──────────────────────────────────

export function generateAgentTotpSecret(email: string): {
  base32: string
  uri: string
} {
  const secret = new OTPAuth.Secret({ size: 20 })
  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity Agent',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  })
  return {
    base32: secret.base32,
    uri: totp.toString(),
  }
}

export function buildAgentTotpUri(base32: string, email: string): string {
  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity Agent',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(base32),
  })
  return totp.toString()
}

export function verifyAgentTotpCode(plainBase32: string, code: string): boolean {
  const clean = code.replace(/\s+/g, '')
  if (!/^\d{6}$/.test(clean)) return false

  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity Agent',
    label: 'Agent',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(plainBase32),
  })

  const delta = totp.validate({ token: clean, window: 1 })
  return delta !== null
}

/**
 * Verifies a 6-digit TOTP code and prevents replay within the ±30s window
 * using a per-advisor Redis NX key.
 */
export async function verifyAgentTotpCodeOnce(
  advisorId: string,
  plainBase32: string,
  code: string,
): Promise<boolean> {
  if (!verifyAgentTotpCode(plainBase32, code)) return false

  const redis = getRedis()
  if (!redis) return process.env.NODE_ENV !== 'production'

  const clean = code.replace(/\s+/g, '')
  try {
    const ok = await redis.set(`agent_totp_used:${advisorId}:${clean}`, '1', {
      nx: true,
      ex: 90,
    })
    return ok === 'OK'
  } catch (err) {
    logger.error('[agent-auth] Redis TOTP replay check failed:', { detail: err })
    return process.env.NODE_ENV !== 'production'
  }
}

// ── Pending TOTP Enrollment Store (Redis or Dev fallback) ──────

const devPendingEnrollMap = new Map<string, { encrypted: string; expiresAt: number }>()

export async function storePendingTotpEnrollment(
  advisorId: string,
  encryptedSecret: string,
): Promise<void> {
  const redis = getRedis()
  if (redis) {
    await redis.set(`agent_totp_enroll:${advisorId}`, encryptedSecret, {
      ex: AGENT_TOTP_ENROLL_TTL_SEC,
    })
    return
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Redis is required for TOTP enrollment in production')
  }
  devPendingEnrollMap.set(advisorId, {
    encrypted: encryptedSecret,
    expiresAt: Date.now() + AGENT_TOTP_ENROLL_TTL_SEC * 1000,
  })
}

export async function getPendingTotpEnrollment(advisorId: string): Promise<string | null> {
  const redis = getRedis()
  if (redis) {
    const val = await redis.get<string>(`agent_totp_enroll:${advisorId}`)
    return typeof val === 'string' && val.length > 0 ? val : null
  }
  const entry = devPendingEnrollMap.get(advisorId)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    devPendingEnrollMap.delete(advisorId)
    return null
  }
  return entry.encrypted
}

export async function clearPendingTotpEnrollment(advisorId: string): Promise<void> {
  const redis = getRedis()
  if (redis) {
    await redis.del(`agent_totp_enroll:${advisorId}`)
    return
  }
  devPendingEnrollMap.delete(advisorId)
}

// ── Single-Use Recovery Codes ──────────────────────────────────

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I ambiguity

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = []
  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(8)
    let raw = ''
    for (let j = 0; j < 8; j++) {
      raw += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length]
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`)
  }
  return codes
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function hashRecoveryCode(advisorId: string, code: string): string {
  const normalized = normalizeRecoveryCode(code)
  return createHmac('sha256', getSessionSigningKey())
    .update(`recovery:${advisorId}:${normalized}`)
    .digest('hex')
}

// ── Invite Tokens ──────────────────────────────────────────────

export function generateInviteToken(): { rawToken: string; tokenHash: string; expiresAt: string } {
  const rawToken = randomBytes(32).toString('base64url')
  const tokenHash = sha256Hex(rawToken)
  const expiresAt = new Date(Date.now() + AGENT_INVITE_TTL_MS).toISOString()
  return { rawToken, tokenHash, expiresAt }
}

export function hashInviteToken(rawToken: string): string {
  return sha256Hex(rawToken.trim())
}

// ── Pre-Auth Cookie (Step 1 → Step 2 Bridge) ───────────────────

const devPreAuthMap = new Map<string, { advisorId: string; expiresAt: number }>()

export async function createPreAuthToken(advisorId: string): Promise<string> {
  const nonce = randomBytes(24).toString('base64url')
  const redis = getRedis()
  if (redis) {
    await redis.set(`agent_pre_auth:${nonce}`, advisorId, { ex: AGENT_PRE_AUTH_MAX_AGE })
    return nonce
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Redis is required for agent authentication in production')
  }
  devPreAuthMap.set(nonce, {
    advisorId,
    expiresAt: Date.now() + AGENT_PRE_AUTH_MAX_AGE * 1000,
  })
  return nonce
}

export async function readPreAuthToken(nonce: string): Promise<string | null> {
  if (!nonce) return null
  const redis = getRedis()
  if (redis) {
    const advisorId = await redis.get<string>(`agent_pre_auth:${nonce}`)
    return typeof advisorId === 'string' && advisorId.length > 0 ? advisorId : null
  }
  const entry = devPreAuthMap.get(nonce)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    devPreAuthMap.delete(nonce)
    return null
  }
  return entry.advisorId
}

export async function consumePreAuthToken(nonce: string): Promise<void> {
  if (!nonce) return
  const redis = getRedis()
  if (redis) {
    await redis.del(`agent_pre_auth:${nonce}`)
    return
  }
  devPreAuthMap.delete(nonce)
}

// ── HMAC Session Tokens & Instant Kill-Switch ──────────────────

export function generateAgentSessionToken(params: {
  advisorId: string
  sessionVersion: number
  canAccessLoan: boolean
  canAccessProperty: boolean
}): { token: string; tokenId: string } {
  const tokenId = randomUUID()
  const flags = (params.canAccessLoan ? 1 : 0) | (params.canAccessProperty ? 2 : 0)
  const timestamp = Date.now().toString(36)
  const payload = `${tokenId}.${params.advisorId}.${params.sessionVersion}.${flags}.${timestamp}`
  const signature = createHmac('sha256', getSessionSigningKey()).update(payload).digest('hex')
  return {
    tokenId,
    token: `${payload}.${signature}`,
  }
}

export function verifyAgentSessionSignature(token: string): {
  tokenId: string
  advisorId: string
  sessionVersion: number
  canAccessLoan: boolean
  canAccessProperty: boolean
} | null {
  const parts = token.split('.')
  if (parts.length !== 6) return null

  const [tokenId, advisorId, versionStr, flagsStr, timestamp, providedSig] = parts
  const sessionVersion = parseInt(versionStr, 10)
  const flags = parseInt(flagsStr, 10)
  const createdAt = parseInt(timestamp, 36)

  if (
    !tokenId ||
    !advisorId ||
    isNaN(sessionVersion) ||
    isNaN(flags) ||
    isNaN(createdAt) ||
    Date.now() - createdAt > AGENT_SESSION_MAX_AGE * 1000
  ) {
    return null
  }

  const payload = `${tokenId}.${advisorId}.${versionStr}.${flagsStr}.${timestamp}`
  const expectedSig = createHmac('sha256', getSessionSigningKey()).update(payload).digest('hex')

  try {
    const providedBuf = Buffer.from(providedSig, 'hex')
    const expectedBuf = Buffer.from(expectedSig, 'hex')
    if (providedBuf.length !== expectedBuf.length) return null
    if (!timingSafeEqual(providedBuf, expectedBuf)) return null
  } catch {
    return null
  }

  return {
    tokenId,
    advisorId,
    sessionVersion,
    canAccessLoan: (flags & 1) !== 0,
    canAccessProperty: (flags & 2) !== 0,
  }
}

export async function storeAgentSession(params: {
  tokenId: string
  advisorId: string
  sessionVersion: number
  canAccessLoan: boolean
  canAccessProperty: boolean
}): Promise<boolean> {
  const redis = getRedis()
  if (!redis) {
    return process.env.NODE_ENV !== 'production'
  }
  try {
    const record = JSON.stringify({
      advisorId: params.advisorId,
      sessionVersion: params.sessionVersion,
      canAccessLoan: params.canAccessLoan,
      canAccessProperty: params.canAccessProperty,
    })
    await Promise.all([
      redis.set(`agent_session:${params.tokenId}`, record, { ex: AGENT_SESSION_MAX_AGE }),
      redis.sadd(`agent_sessions:${params.advisorId}`, params.tokenId),
      redis.expire(`agent_sessions:${params.advisorId}`, AGENT_SESSION_MAX_AGE + 60),
    ])
    return true
  } catch (err) {
    logger.error('[agent-auth] Redis storeAgentSession failed:', { detail: err })
    return false
  }
}

export async function deleteAgentSession(token: string): Promise<void> {
  const parsed = verifyAgentSessionSignature(token)
  const redis = getRedis()
  if (!redis || !parsed) return
  try {
    await Promise.all([
      redis.del(`agent_session:${parsed.tokenId}`),
      redis.srem(`agent_sessions:${parsed.advisorId}`, parsed.tokenId),
    ])
  } catch (err) {
    logger.error('[agent-auth] Redis deleteAgentSession failed:', { detail: err })
  }
}

/**
 * Instant Kill-Switch: removes every active Redis session for an advisor.
 * Called on deactivation, role changes, password resets, or 2FA resets.
 */
export async function revokeAllAgentSessions(advisorId: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    const tokenIds = await redis.smembers<string[]>(`agent_sessions:${advisorId}`)
    if (Array.isArray(tokenIds) && tokenIds.length > 0) {
      await Promise.all(tokenIds.map((id) => redis.del(`agent_session:${id}`)))
    }
    await redis.del(`agent_sessions:${advisorId}`)
  } catch (err) {
    logger.error('[agent-auth] Redis revokeAllAgentSessions failed:', { detail: err })
  }
}

// ── API Route Guard ────────────────────────────────────────────

/**
 * Verifies the agent's signed cookie, Redis session, and live `advisors` DB row
 * (confirming `is_active`, `portal_status === 'active'`, matching `session_version`,
 * and optional vertical role permission).
 */
export async function requireAgentSession(
  request: NextRequest,
  requiredVertical?: AgentVertical,
): Promise<AuthenticatedAgent | null> {
  const cookie = request.cookies.get(AGENT_COOKIE_NAME)
  if (!cookie?.value) return null

  const parsed = verifyAgentSessionSignature(cookie.value)
  if (!parsed) return null

  const redis = getRedis()
  if (redis) {
    try {
      const exists = await redis.get(`agent_session:${parsed.tokenId}`)
      if (exists === null) return null
    } catch (err) {
      logger.error('[agent-auth] Redis verify failed:', { detail: err })
      if (process.env.NODE_ENV === 'production') return null
    }
  } else if (process.env.NODE_ENV === 'production') {
    logger.error('[agent-auth] CRITICAL: Redis missing in production — blocking agent access')
    return null
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return null

  const { data: advisor, error } = await supabase
    .from('advisors')
    .select(
      'id, name, email, phone, is_active, can_access_loan, can_access_property, visibility_scope, portal_status, totp_enabled, session_version',
    )
    .eq('id', parsed.advisorId)
    .maybeSingle()

  if (error || !advisor) return null
  if (!advisor.is_active || advisor.portal_status !== 'active' || !advisor.totp_enabled) {
    return null
  }
  if (Number(advisor.session_version) !== parsed.sessionVersion) {
    return null
  }

  const canAccessLoan = Boolean(advisor.can_access_loan)
  const canAccessProperty = Boolean(advisor.can_access_property)

  if (requiredVertical === 'loan' && !canAccessLoan) return null
  if (requiredVertical === 'property' && !canAccessProperty) return null
  if (!canAccessLoan && !canAccessProperty) return null

  return {
    id: String(advisor.id),
    name: String(advisor.name),
    email: String(advisor.email ?? ''),
    phone: (advisor.phone as string | null) ?? null,
    canAccessLoan,
    canAccessProperty,
    visibilityScope:
      advisor.visibility_scope === 'team_pool' ? 'team_pool' : 'assigned_only',
    sessionVersion: Number(advisor.session_version),
    tokenId: parsed.tokenId,
  }
}

export function agentCookieOptions(maxAge = AGENT_SESSION_MAX_AGE) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    maxAge,
    path: '/',
  }
}
