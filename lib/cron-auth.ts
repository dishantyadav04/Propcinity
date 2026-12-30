import { createHash, timingSafeEqual } from 'crypto'

/**
 * Constant-time Bearer token check for scheduled cron endpoints.
 * Hashes both values with SHA-256 so `timingSafeEqual` compares equal-length
 * digests without leaking secret length or prefix matches.
 */
export function verifyCronAuthorization(
  authorizationHeader: string | null,
  expectedSecret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!expectedSecret || !authorizationHeader) return false
  const expectedHeader = `Bearer ${expectedSecret}`
  const expectedDigest = createHash('sha256').update(expectedHeader).digest()
  const actualDigest = createHash('sha256').update(authorizationHeader).digest()
  return timingSafeEqual(expectedDigest, actualDigest)
}
