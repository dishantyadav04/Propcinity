// lib/admin-auth-edge.ts
// Edge Runtime compatible — uses Web Crypto only (no Node.js crypto imports)
// Used exclusively by proxy.ts (middleware). API routes use lib/admin-auth.ts.

import type { NextRequest } from 'next/server'
import { getRedis } from '@/lib/redis'

export const ADMIN_COOKIE_NAME = 'admin_session'

const VALID_ROLES = new Set(['super_admin', 'editor', 'viewer'])
const ADMIN_COOKIE_MAX_AGE_MS = 60 * 60 * 24 * 7 * 1000

// ── Web Crypto helpers ─────────────────────────────────────────

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function hmacSha256Hex(key: CryptoKey, data: string): Promise<string> {
  const encoded = new TextEncoder().encode(data)
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, encoded)
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function importHmacKey(rawHex: string): Promise<CryptoKey> {
  const bytes = new Uint8Array(rawHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  return globalThis.crypto.subtle.importKey(
    'raw',
    bytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
}

function hexToBytes(hex: string): Uint8Array {
  const pairs = hex.match(/.{2}/g)
  if (!pairs) return new Uint8Array(0)
  return new Uint8Array(pairs.map((h) => parseInt(h, 16)))
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  const bytesA = hexToBytes(a)
  const bytesB = hexToBytes(b)
  let diff = 0
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i]
  }
  return diff === 0
}

// ── Token verification (v1 legacy + v2 per-admin) ──────────────
// Must match lib/admin-auth.ts:
// signing secret = ADMIN_SESSION_SECRET || ADMIN_PASSWORD
// v1: tokenId.timestamp.signature
// v2: v2.tokenId.adminId.sessionVersion.role.timestamp.signature

async function verifyTokenAndExtractId(token: string): Promise<string | null> {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() || process.env.ADMIN_PASSWORD
  if (!secret) return null

  const parts = token.split('.')
  let tokenId = ''
  let timestamp = ''
  let providedSig = ''
  let payload = ''

  if (parts.length === 3) {
    ;[tokenId, timestamp, providedSig] = parts
    payload = `${tokenId}.${timestamp}`
  } else if (parts.length === 7 && parts[0] === 'v2') {
    const [, id, adminId, versionStr, roleStr, ts, sig] = parts
    if (!id || !adminId || isNaN(parseInt(versionStr, 10)) || !VALID_ROLES.has(roleStr)) {
      return null
    }
    tokenId = id
    timestamp = ts
    providedSig = sig
    payload = `v2.${id}.${adminId}.${versionStr}.${roleStr}.${ts}`
  } else {
    return null
  }

  const createdAt = parseInt(timestamp, 36)
  if (!tokenId || isNaN(createdAt) || Date.now() - createdAt > ADMIN_COOKIE_MAX_AGE_MS) {
    return null
  }

  try {
    const keyHex = await sha256Hex(secret)
    const hmacKey = await importHmacKey(keyHex)
    const expectedSig = await hmacSha256Hex(hmacKey, payload)
    return timingSafeEqualHex(providedSig, expectedSig) ? tokenId : null
  } catch {
    return null
  }
}

// ── Public API ─────────────────────────────────────────────────

export async function isAdminAuthenticatedEdge(request: NextRequest): Promise<boolean> {
  const cookie = request.cookies.get(ADMIN_COOKIE_NAME)
  if (!cookie?.value) return false
  const tokenId = await verifyTokenAndExtractId(cookie.value)
  if (!tokenId) return false

  const redis = getRedis()
  if (!redis) return process.env.NODE_ENV !== 'production'

  try {
    const exists = await redis.get(`admin_session:${tokenId}`)
    return exists !== null
  } catch {
    return process.env.NODE_ENV !== 'production'
  }
}
