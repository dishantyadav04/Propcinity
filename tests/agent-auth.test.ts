import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as OTPAuth from 'otpauth'
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateAgentSessionToken,
  generateAgentTotpSecret,
  generateInviteToken,
  generateRecoveryCodes,
  hashAgentPassword,
  hashInviteToken,
  hashRecoveryCode,
  normalizeRecoveryCode,
  validateAgentPasswordStrength,
  verifyAgentPassword,
  verifyAgentSessionSignature,
  verifyAgentTotpCode,
} from '@/lib/agent-auth'

describe('lib/agent-auth', () => {
  const prevSessionSecret = process.env.AGENT_SESSION_SECRET
  const prevTotpKey = process.env.AGENT_TOTP_ENCRYPTION_KEY

  beforeEach(() => {
    process.env.AGENT_SESSION_SECRET = 'test-agent-session-secret-0123456789abcdef'
    process.env.AGENT_TOTP_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  })

  afterEach(() => {
    process.env.AGENT_SESSION_SECRET = prevSessionSecret
    process.env.AGENT_TOTP_ENCRYPTION_KEY = prevTotpKey
  })

  describe('password policy & scrypt hashing', () => {
    it('enforces strong passwords (min 12 chars, mixed case, digit)', () => {
      expect(validateAgentPasswordStrength('short1A')).toBeTruthy()
      expect(validateAgentPasswordStrength('alllowercase1234')).toBeTruthy()
      expect(validateAgentPasswordStrength('NoNumbersHereAtAll')).toBeTruthy()
      expect(validateAgentPasswordStrength('PropcinityAgent2026')).toBeNull()
    })

    it('hashes and verifies passwords with unique random salts', () => {
      const h1 = hashAgentPassword('PropcinityAgent2026')
      const h2 = hashAgentPassword('PropcinityAgent2026')
      expect(h1).not.toBe(h2)
      expect(h1.startsWith('scrypt$')).toBe(true)
      expect(verifyAgentPassword('PropcinityAgent2026', h1)).toBe(true)
      expect(verifyAgentPassword('WrongPassword2026', h1)).toBe(false)
      expect(verifyAgentPassword('PropcinityAgent2026', 'malformed')).toBe(false)
    })
  })

  describe('AES-256-GCM TOTP encryption & verification', () => {
    it('encrypts and decrypts a TOTP secret and rejects tampered ciphertext', () => {
      const { base32, uri } = generateAgentTotpSecret('rahul@propcinity.in')
      expect(uri).toContain('otpauth://totp/Propcinity%20Agent:rahul%40propcinity.in')

      const encrypted = encryptTotpSecret(base32)
      expect(encrypted.startsWith('v1:')).toBe(true)
      expect(encrypted).not.toContain(base32)
      expect(decryptTotpSecret(encrypted)).toBe(base32)

      // Flip a character in the ciphertext — GCM auth tag must reject it
      const tampered = encrypted.slice(0, -2) + (encrypted.endsWith('ff') ? '00' : 'ff')
      expect(() => decryptTotpSecret(tampered)).toThrow()
    })

    it('validates live RFC 6238 6-digit TOTP codes', () => {
      const { base32 } = generateAgentTotpSecret('priya@propcinity.in')
      const totp = new OTPAuth.TOTP({
        issuer: 'Propcinity Agent',
        label: 'priya@propcinity.in',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(base32),
      })
      const liveCode = totp.generate()
      expect(verifyAgentTotpCode(base32, liveCode)).toBe(true)
      expect(verifyAgentTotpCode(base32, `${liveCode.slice(0, 3)} ${liveCode.slice(3)}`)).toBe(true)
      expect(verifyAgentTotpCode(base32, '000000')).toBe(liveCode === '000000')
      expect(verifyAgentTotpCode(base32, '12345')).toBe(false)
    })
  })

  describe('recovery codes & invite tokens', () => {
    it('generates 8 formatted single-use recovery codes and hashes them deterministically per advisor', () => {
      const codes = generateRecoveryCodes(8)
      expect(codes).toHaveLength(8)
      for (const code of codes) {
        expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
      }
      const advisorA = '11111111-1111-1111-1111-111111111111'
      const advisorB = '22222222-2222-2222-2222-222222222222'
      expect(normalizeRecoveryCode(codes[0].toLowerCase())).toBe(codes[0].replace('-', ''))
      expect(hashRecoveryCode(advisorA, codes[0])).toBe(
        hashRecoveryCode(advisorA, codes[0].toLowerCase().replace('-', ' ')),
      )
      expect(hashRecoveryCode(advisorA, codes[0])).not.toBe(hashRecoveryCode(advisorB, codes[0]))
    })

    it('generates high-entropy invite tokens whose SHA-256 hash matches', () => {
      const { rawToken, tokenHash, expiresAt } = generateInviteToken()
      expect(rawToken.length).toBeGreaterThanOrEqual(40)
      expect(hashInviteToken(rawToken)).toBe(tokenHash)
      expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now() + 1000 * 60 * 60 * 47)
    })
  })

  describe('session token signing & role flags', () => {
    it('signs and verifies agent session tokens with role bitmasks', () => {
      const advisorId = '11111111-1111-1111-1111-111111111111'
      const { token, tokenId } = generateAgentSessionToken({
        advisorId,
        sessionVersion: 3,
        canAccessLoan: true,
        canAccessProperty: false,
      })

      const parsed = verifyAgentSessionSignature(token)
      expect(parsed).toEqual({
        tokenId,
        advisorId,
        sessionVersion: 3,
        canAccessLoan: true,
        canAccessProperty: false,
      })

      // Tampering with flags bitmask must fail HMAC verification
      const parts = token.split('.')
      parts[3] = '3' // try to escalate from loan-only (1) to both (3)
      expect(verifyAgentSessionSignature(parts.join('.'))).toBeNull()
    })
  })
})
