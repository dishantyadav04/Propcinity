// lib/admin-auth.ts
// Node-runtime security core for admin.propcinity.in:
// - Decoupled HMAC-SHA256 session signing key (ADMIN_SESSION_SECRET, with safe dev fallback)
// - Per-admin accounts with scrypt password hashing, AES-256-GCM encrypted TOTP 2FA,
//   single-use recovery codes, RBAC roles (super_admin | editor | viewer), and instant
//   per-admin Redis session revocation
// - Backward-compatible break-glass fallback for legacy ADMIN_PASSWORD + ADMIN_TOTP_SECRET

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
import { NextRequest } from 'next/server'
import * as OTPAuth from 'otpauth'
import { getRedis } from '@/lib/redis'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

export const ADMIN_COOKIE_NAME = 'admin_session'
export const ADMIN_COOKIE_MAX_AGE = 60 * 60 * 24 * 7

export type AdminRole = 'super_admin' | 'editor' | 'viewer'

export interface AuthenticatedAdmin {
  id: string | null
  name: string
  email: string
  role: AdminRole
  sessionVersion: number
  tokenId: string
  isLegacy: boolean
}

export interface AdminUserRecord {
  id: string
  name: string
  email: string
  role: AdminRole
  password_hash: string
  totp_secret_encrypted: string | null
  totp_enabled: boolean
  is_active: boolean
  session_version: number
}

const VALID_ROLES = new Set<AdminRole>(['super_admin', 'editor', 'viewer'])

// ── Helpers & Key Derivation ───────────────────────────────────

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function getAdminPassword(): string {
  const password = process.env.ADMIN_PASSWORD
  if (!password) throw new Error('ADMIN_PASSWORD environment variable is not set')
  return password
}

let warnedMissingSessionSecret = false

/**
 * Decouples session HMAC signing from ADMIN_PASSWORD by preferring ADMIN_SESSION_SECRET.
 * Falls back to ADMIN_PASSWORD only during transition when ADMIN_SESSION_SECRET is unset.
 */
function getSigningSecret(): string {
  const dedicated = process.env.ADMIN_SESSION_SECRET?.trim()
  if (dedicated) return dedicated
  if (process.env.NODE_ENV === 'production' && !warnedMissingSessionSecret) {
    warnedMissingSessionSecret = true
    logger.warn('ADMIN_SESSION_SECRET is not set; falling back to ADMIN_PASSWORD for HMAC signing. Configure a dedicated ADMIN_SESSION_SECRET.')
  }
  return getAdminPassword()
}

function getSigningKey(): Buffer {
  return Buffer.from(sha256Hex(getSigningSecret()), 'hex')
}

function getTotpEncryptionKey(): Buffer {
  const raw = process.env.ADMIN_TOTP_ENCRYPTION_KEY?.trim()
  if (raw) {
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return Buffer.from(raw, 'hex')
    }
    return createHash('sha256').update(raw).digest()
  }
  if (process.env.ADMIN_SESSION_SECRET?.trim()) {
    return createHash('sha256').update(`admin-totp:${process.env.ADMIN_SESSION_SECRET.trim()}`).digest()
  }
  if (process.env.NODE_ENV !== 'production' && process.env.ADMIN_PASSWORD) {
    return createHash('sha256').update(`dev-admin-totp:${process.env.ADMIN_PASSWORD}`).digest()
  }
  throw new Error('ADMIN_TOTP_ENCRYPTION_KEY environment variable is not set')
}

// ── Legacy Break-Glass Password & TOTP Check ───────────────────

export function checkAdminPassword(password: string): boolean {
  const expected = Buffer.from(sha256Hex(getAdminPassword()), 'hex')
  const provided = Buffer.from(sha256Hex(password), 'hex')
  if (expected.length !== provided.length) return false
  return timingSafeEqual(expected, provided)
}

function getTotpSecret(): string | null {
  return process.env.ADMIN_TOTP_SECRET || null
}

export function isTotpEnabled(): boolean {
  return !!getTotpSecret()
}

export function verifyTotpCode(code: string): boolean {
  const secretStr = getTotpSecret()
  if (!secretStr) return false

  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity',
    label: 'Admin',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretStr),
  })

  const delta = totp.validate({ token: code.replace(/\s/g, ''), window: 1 })
  return delta !== null
}

export async function verifyTotpCodeOnce(code: string): Promise<boolean> {
  if (!verifyTotpCode(code)) return false
  const redis = getRedis()
  if (!redis) return process.env.NODE_ENV !== 'production'
  const clean = code.replace(/\s/g, '')
  const ok = await redis.set(`admin_totp_used:${clean}`, '1', { nx: true, ex: 90 })
  return ok === 'OK'
}

export function generateTotpQrUrl(): string | null {
  const secretStr = getTotpSecret()
  if (!secretStr) return null

  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity',
    label: 'Admin',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretStr),
  })

  return totp.toString()
}

// ── Per-Admin scrypt Password Hashing ──────────────────────────

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64

export function validateAdminPasswordStrength(password: string): string | null {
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

export function hashAdminPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  }).toString('hex')
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`
}

export function verifyAdminPassword(password: string, storedHash: string | null | undefined): boolean {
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

// ── Per-Admin AES-256-GCM Encrypted TOTP & Recovery Codes ──────

export function encryptAdminTotpSecret(plainBase32: string): string {
  const key = getTotpEncryptionKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plainBase32, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

export function decryptAdminTotpSecret(ciphertext: string): string {
  const parts = ciphertext.split(':')
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted admin TOTP secret format')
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

export function generateAdminTotpSecret(email: string): { base32: string; uri: string } {
  const secret = new OTPAuth.Secret({ size: 20 })
  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity Admin',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  })
  return { base32: secret.base32, uri: totp.toString() }
}

export function verifyAdminUserTotpCode(plainBase32: string, code: string): boolean {
  const clean = code.replace(/\s+/g, '')
  if (!/^\d{6}$/.test(clean)) return false
  const totp = new OTPAuth.TOTP({
    issuer: 'Propcinity Admin',
    label: 'Admin',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(plainBase32),
  })
  return totp.validate({ token: clean, window: 1 }) !== null
}

export async function verifyAdminUserTotpCodeOnce(
  adminId: string,
  plainBase32: string,
  code: string,
): Promise<boolean> {
  if (!verifyAdminUserTotpCode(plainBase32, code)) return false
  const redis = getRedis()
  if (!redis) return process.env.NODE_ENV !== 'production'
  const clean = code.replace(/\s+/g, '')
  try {
    const ok = await redis.set(`admin_totp_used:${adminId}:${clean}`, '1', { nx: true, ex: 90 })
    return ok === 'OK'
  } catch (err) {
    logger.error('Redis admin TOTP replay check failed', { err })
    return process.env.NODE_ENV !== 'production'
  }
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateAdminRecoveryCodes(count = 8): string[] {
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

export function hashAdminRecoveryCode(adminId: string, code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return createHmac('sha256', getSigningKey())
    .update(`admin-recovery:${adminId}:${normalized}`)
    .digest('hex')
}

// ── HMAC Session Tokens (v1 legacy + v2 per-admin RBAC) ────────
// v1 format: tokenId.timestamp.signature
// v2 format: v2.tokenId.adminId.sessionVersion.role.timestamp.signature

export function generateSessionToken(): string {
  const tokenId = randomUUID()
  const timestamp = Date.now().toString(36)
  const payload = `${tokenId}.${timestamp}`
  const signature = createHmac('sha256', getSigningKey()).update(payload).digest('hex')
  return `${payload}.${signature}`
}

export function generateAdminUserSessionToken(params: {
  adminId: string
  sessionVersion: number
  role: AdminRole
}): { token: string; tokenId: string } {
  const tokenId = randomUUID()
  const timestamp = Date.now().toString(36)
  const payload = `v2.${tokenId}.${params.adminId}.${params.sessionVersion}.${params.role}.${timestamp}`
  const signature = createHmac('sha256', getSigningKey()).update(payload).digest('hex')
  return { tokenId, token: `${payload}.${signature}` }
}

type ParsedToken =
  | { version: 'v1'; tokenId: string }
  | { version: 'v2'; tokenId: string; adminId: string; sessionVersion: number; role: AdminRole }

function verifyHmacHex(payload: string, providedSig: string): boolean {
  const expectedSig = createHmac('sha256', getSigningKey()).update(payload).digest('hex')
  try {
    const sigBuf = Buffer.from(providedSig, 'hex')
    const expBuf = Buffer.from(expectedSig, 'hex')
    if (sigBuf.length !== expBuf.length) return false
    return timingSafeEqual(sigBuf, expBuf)
  } catch {
    return false
  }
}

export function parseAdminSessionSignature(token: string): ParsedToken | null {
  const parts = token.split('.')

  if (parts.length === 3) {
    const [tokenId, timestamp, signature] = parts
    const createdAt = parseInt(timestamp, 36)
    if (!tokenId || isNaN(createdAt) || Date.now() - createdAt > ADMIN_COOKIE_MAX_AGE * 1000) {
      return null
    }
    const payload = `${tokenId}.${timestamp}`
    if (!verifyHmacHex(payload, signature)) return null
    return { version: 'v1', tokenId }
  }

  if (parts.length === 7 && parts[0] === 'v2') {
    const [, tokenId, adminId, versionStr, roleStr, timestamp, signature] = parts
    const sessionVersion = parseInt(versionStr, 10)
    const createdAt = parseInt(timestamp, 36)
    const role = roleStr as AdminRole
    if (
      !tokenId ||
      !adminId ||
      isNaN(sessionVersion) ||
      !VALID_ROLES.has(role) ||
      isNaN(createdAt) ||
      Date.now() - createdAt > ADMIN_COOKIE_MAX_AGE * 1000
    ) {
      return null
    }
    const payload = `v2.${tokenId}.${adminId}.${versionStr}.${roleStr}.${timestamp}`
    if (!verifyHmacHex(payload, signature)) return null
    return { version: 'v2', tokenId, adminId, sessionVersion, role }
  }

  return null
}

export function extractTokenId(token: string): string {
  const parts = token.split('.')
  if (parts.length === 7 && parts[0] === 'v2') return parts[1] || ''
  return parts[0] || ''
}

// ── Redis Session Storage & Instant Kill-Switch ────────────────

export async function storeSessionToken(token: string): Promise<boolean> {
  const redis = getRedis()
  if (!redis) {
    logger.warn('Redis not configured — admin session stored in cookie only (dev mode)')
    return process.env.NODE_ENV !== 'production'
  }
  const parsed = parseAdminSessionSignature(token)
  const tokenId = parsed?.tokenId ?? extractTokenId(token)
  try {
    if (parsed?.version === 'v2') {
      const record = JSON.stringify({
        adminId: parsed.adminId,
        sessionVersion: parsed.sessionVersion,
        role: parsed.role,
      })
      await Promise.all([
        redis.set(`admin_session:${tokenId}`, record, { ex: ADMIN_COOKIE_MAX_AGE }),
        redis.sadd(`admin_sessions:${parsed.adminId}`, tokenId),
        redis.expire(`admin_sessions:${parsed.adminId}`, ADMIN_COOKIE_MAX_AGE + 60),
      ])
    } else {
      await redis.set(`admin_session:${tokenId}`, '1', { ex: ADMIN_COOKIE_MAX_AGE })
    }
    return true
  } catch (err) {
    logger.error('Redis storeSessionToken failed', { err })
    return false
  }
}

export async function verifySessionToken(token: string): Promise<boolean> {
  const parsed = parseAdminSessionSignature(token)
  if (!parsed) return false

  const redis = getRedis()
  if (!redis) {
    if (process.env.NODE_ENV === 'production') {
      logger.error('CRITICAL: Redis not configured — blocking admin access (fail-closed)')
      return false
    }
    return true
  }

  try {
    const exists = await redis.get(`admin_session:${parsed.tokenId}`)
    if (exists === null) {
      logger.warn('Admin session token not found in Redis', { tokenId: parsed.tokenId })
      return false
    }
    return true
  } catch (err) {
    logger.error('Redis verifySessionToken failed — blocking access', { err })
    return process.env.NODE_ENV !== 'production'
  }
}

export async function deleteSessionToken(token: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  const parsed = parseAdminSessionSignature(token)
  const tokenId = parsed?.tokenId ?? extractTokenId(token)
  try {
    const ops: Promise<unknown>[] = [redis.del(`admin_session:${tokenId}`)]
    if (parsed?.version === 'v2') {
      ops.push(redis.srem(`admin_sessions:${parsed.adminId}`, tokenId))
    }
    await Promise.all(ops)
  } catch (err) {
    logger.error('Redis deleteSessionToken failed', { err })
  }
}

/**
 * Instant Kill-Switch: removes every active Redis session for an admin account.
 */
export async function revokeAllAdminSessions(adminId: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    const tokenIds = await redis.smembers<string[]>(`admin_sessions:${adminId}`)
    if (Array.isArray(tokenIds) && tokenIds.length > 0) {
      await Promise.all(tokenIds.map((id) => redis.del(`admin_session:${id}`)))
    }
    await redis.del(`admin_sessions:${adminId}`)
  } catch (err) {
    logger.error('Redis revokeAllAdminSessions failed', { err, adminId })
  }
}

// ── Route Guards (RBAC + Per-Admin Identity) ───────────────────

function extractCookieFromRequest(request: Request | NextRequest): string | null {
  if ('cookies' in request && typeof request.cookies?.get === 'function') {
    return request.cookies.get(ADMIN_COOKIE_NAME)?.value ?? null
  }
  const cookieHeader = request.headers.get('cookie')
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [rawName, ...rest] = part.trim().split('=')
    if (rawName === ADMIN_COOKIE_NAME) {
      return decodeURIComponent(rest.join('='))
    }
  }
  return null
}

/**
 * Verifies the admin session cookie, Redis revocation state, and (for per-admin v2 tokens)
 * live `admin_users` DB status (`is_active`, `session_version`, RBAC role).
 */
export async function requireAdminSession(
  request: Request | NextRequest,
  allowedRoles?: readonly AdminRole[],
): Promise<AuthenticatedAdmin | null> {
  const token = extractCookieFromRequest(request)
  if (!token) return null

  const parsed = parseAdminSessionSignature(token)
  if (!parsed) return null

  const valid = await verifySessionToken(token)
  if (!valid) return null

  if (parsed.version === 'v1') {
    if (allowedRoles && !allowedRoles.includes('super_admin')) return null
    return {
      id: null,
      name: 'Admin',
      email: 'admin@propcinity.in',
      role: 'super_admin',
      sessionVersion: 1,
      tokenId: parsed.tokenId,
      isLegacy: true,
    }
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return null

  const { data: admin, error } = await supabase
    .from('admin_users')
    .select('id, name, email, role, is_active, session_version, totp_enabled')
    .eq('id', parsed.adminId)
    .maybeSingle()

  if (error || !admin) return null
  if (!admin.is_active) return null
  if (process.env.NODE_ENV === 'production' && !admin.totp_enabled) return null
  if (Number(admin.session_version) !== parsed.sessionVersion) return null

  const role = admin.role as AdminRole
  if (!VALID_ROLES.has(role)) return null
  if (allowedRoles && !allowedRoles.includes(role)) return null

  return {
    id: String(admin.id),
    name: String(admin.name),
    email: String(admin.email),
    role,
    sessionVersion: Number(admin.session_version),
    tokenId: parsed.tokenId,
    isLegacy: false,
  }
}

export async function isAdminAuthenticated(
  request: NextRequest,
  allowedRoles?: readonly AdminRole[],
): Promise<boolean> {
  const session = await requireAdminSession(request, allowedRoles)
  return session !== null
}
