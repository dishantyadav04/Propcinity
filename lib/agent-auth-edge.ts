// lib/agent-auth-edge.ts
// Edge Runtime compatible — uses Web Crypto only (no Node.js crypto imports).
// Used exclusively by proxy.ts. API routes use lib/agent-auth.ts.

import type { NextRequest } from 'next/server'
import { getRedis } from '@/lib/redis'

export const AGENT_COOKIE_NAME = 'agent_session'
export const AGENT_SESSION_MAX_AGE_MS = 60 * 60 * 24 * 1000 // 24 hours

export interface EdgeAgentSession {
  tokenId: string
  advisorId: string
  sessionVersion: number
  canAccessLoan: boolean
  canAccessProperty: boolean
}

function getEdgeSigningMaterial(): string | null {
  if (process.env.AGENT_SESSION_SECRET) {
    return process.env.AGENT_SESSION_SECRET
  }
  // In local dev, allow deriving from ADMIN_PASSWORD so setup stays frictionless.
  // In production, require an explicit AGENT_SESSION_SECRET (fail-closed).
  if (process.env.NODE_ENV !== 'production' && process.env.ADMIN_PASSWORD) {
    return `dev-agent-session:${process.env.ADMIN_PASSWORD}`
  }
  return null
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function importHmacKey(rawHex: string): Promise<CryptoKey> {
  const pairs = rawHex.match(/.{2}/g)
  const bytes = new Uint8Array((pairs ?? []).map((h) => parseInt(h, 16)))
  return globalThis.crypto.subtle.importKey(
    'raw',
    bytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
}

async function hmacSha256Hex(key: CryptoKey, data: string): Promise<string> {
  const encoded = new TextEncoder().encode(data)
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, encoded)
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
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

// Token format (matches lib/agent-auth.ts):
// tokenId.advisorId.sessionVersion.flags.timestamp.signature
// flags: bitmask (1 = loan, 2 = property, 3 = both)
async function parseAndVerifyToken(token: string): Promise<EdgeAgentSession | null> {
  const secret = getEdgeSigningMaterial()
  if (!secret) return null

  const parts = token.split('.')
  if (parts.length !== 6) return null

  const [tokenId, advisorId, versionStr, flagsStr, timestamp, providedSig] = parts
  if (!tokenId || !advisorId) return null

  const sessionVersion = parseInt(versionStr, 10)
  const flags = parseInt(flagsStr, 10)
  const createdAt = parseInt(timestamp, 36)
  if (
    isNaN(sessionVersion) ||
    isNaN(flags) ||
    isNaN(createdAt) ||
    Date.now() - createdAt > AGENT_SESSION_MAX_AGE_MS
  ) {
    return null
  }

  const payload = `${tokenId}.${advisorId}.${versionStr}.${flagsStr}.${timestamp}`
  try {
    const keyHex = await sha256Hex(secret)
    const hmacKey = await importHmacKey(keyHex)
    const expectedSig = await hmacSha256Hex(hmacKey, payload)
    if (!timingSafeEqualHex(providedSig, expectedSig)) return null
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

export async function getAgentSessionEdge(
  request: NextRequest,
): Promise<EdgeAgentSession | null> {
  const cookie = request.cookies.get(AGENT_COOKIE_NAME)
  if (!cookie?.value) return null

  const parsed = await parseAndVerifyToken(cookie.value)
  if (!parsed) return null

  const redis = getRedis()
  if (!redis) {
    return process.env.NODE_ENV !== 'production' ? parsed : null
  }

  try {
    const stored = await redis.get<string | Record<string, unknown>>(
      `agent_session:${parsed.tokenId}`,
    )
    if (!stored) return null

    const data = typeof stored === 'string' ? JSON.parse(stored) : stored
    if (
      data.advisorId !== parsed.advisorId ||
      Number(data.sessionVersion) !== parsed.sessionVersion
    ) {
      return null
    }

    return {
      tokenId: parsed.tokenId,
      advisorId: parsed.advisorId,
      sessionVersion: parsed.sessionVersion,
      canAccessLoan: Boolean(data.canAccessLoan),
      canAccessProperty: Boolean(data.canAccessProperty),
    }
  } catch {
    return process.env.NODE_ENV !== 'production' ? parsed : null
  }
}
