import { Ratelimit } from '@upstash/ratelimit'
import { getRedis } from '@/lib/redis'
import { logger } from '@/lib/logger'

function createLimiter(requests: number, windowStr: `${number} ${'s' | 'm' | 'h' | 'd'}`) {
  const redis = getRedis()
  if (!redis) return null
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, windowStr),
    analytics: false,
  })
}

// Per-endpoint limiters
export const aiAskLimiter    = createLimiter(20, '1 h')  // 20 AI questions/hour/IP
export const aiEmbedLimiter  = createLimiter(20, '1 h')  // 20 embedding requests/hour/IP
export const aiRankLimiter   = createLimiter(5, '1 h')   // 5 re-ranks/hour/IP (cached, so rarely hit)
export const leadsLimiter    = createLimiter(10, '1 h')  // 10 lead submissions/hour/IP
export const leadsColdLimiter = createLimiter(10, '1 h') // 10 cold-lead upserts/hour/IP
export const nearbyLimiter   = createLimiter(60, '1 h')  // 60 map lookups/hour/IP
export const adminLoginLimiter = createLimiter(5, '15 m') // 5 login attempts/15min/IP
export const contactLimiter = createLimiter(5, '1 h') // 5 contact submissions/hour/IP
export const publicReadLimiter = createLimiter(120, '1 m') // 120 catalog reads/min/IP
export const reraLookupLimiter = createLimiter(30, '1 m') // 30 live MahaRERA lookups/min/IP
export const projectViewLimiter = createLimiter(60, '1 h') // 60 first-party project view beacons/hour/IP
export const loanMatchLimiter = createLimiter(30, '10 m') // 30 lender match checks/10min/IP
export const loanOtpSendIpLimiter = createLimiter(10, '15 m') // 10 OTP sends/15min/IP
export const loanOtpSendPhoneLimiter = createLimiter(3, '15 m') // 3 OTP sends/15min/phone
export const loanOtpVerifyLimiter = createLimiter(10, '15 m') // 10 OTP verify attempts/15min/IP+phone
export const loanOtpVerifyPhoneLimiter = createLimiter(5, '15 m') // 5 OTP verify attempts/15min/phone (blocks distributed brute-force)
export const loanApplyLimiter = createLimiter(10, '1 h') // 10 loan applications/hour/user+IP
export const agentLoginIpLimiter = createLimiter(10, '15 m') // 10 agent login attempts/15min/IP
export const agentLoginAccountLimiter = createLimiter(5, '15 m') // 5 agent login attempts/15min/email
export const agentTotpLimiter = createLimiter(5, '15 m') // 5 agent TOTP attempts/15min/advisor
export const agentSetupLimiter = createLimiter(10, '15 m') // 10 agent onboarding setup attempts/15min/IP
export const agentApiReadLimiter = createLimiter(120, '1 m') // 120 agent API reads/min/advisor

export function getClientIp(request: Request): string {
  if (process.env.VERCEL === '1') {
    const vercelForwarded = request.headers.get('x-vercel-forwarded-for')
    if (vercelForwarded) return vercelForwarded.split(',')[0]?.trim() ?? 'unknown'
  }

  // x-real-ip is set by Vercel/proxies and cannot be spoofed by clients
  const realIp = request.headers.get('x-real-ip')
  if (realIp) return realIp

  // x-forwarded-for: "client, proxy1, proxy2" — prefer the RIGHTMOST entry
  // (the most recent proxy), which is the one Vercel/edge stacks typically preserve
  // for the client-facing address after proxy hops.
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const parts = forwarded.split(',').map((part) => part.trim()).filter(Boolean)
    return parts[parts.length - 1] ?? 'unknown'
  }

  return 'unknown'
}

export async function checkRateLimit(
  limiter: Ratelimit | null,
  identifier: string
): Promise<{ limited: boolean; retryAfter?: number }> {
  if (!limiter) {
    if (process.env.NODE_ENV === 'production') {
      logger.error('[SECURITY] Rate limiter unavailable in production — blocking request')
      return { limited: true }
    }
    logger.warn('[rate-limit] Rate limiting disabled in development — allowing request')
    return { limited: false }
  }
  const { success, reset } = await limiter.limit(identifier)
  const retryAfter = reset ? Math.max(0, Math.ceil((reset - Date.now()) / 1000)) : undefined
  return { limited: !success, retryAfter }
}
