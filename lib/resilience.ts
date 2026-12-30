/**
 * Resilience primitives for outbound I/O:
 * - `withRetry`: exponential backoff with full jitter for transient failures.
 * - `CircuitBreaker`: closed / open / half-open state machine that fails fast
 *   when a downstream dependency is unhealthy.
 */

export interface RetryOptions {
  /** Maximum total attempts (including initial try). Default: 3. */
  maxAttempts?: number
  /** Base delay in ms before first retry. Default: 250ms. */
  baseDelayMs?: number
  /** Upper bound on retry delay in ms. Default: 5000ms. */
  maxDelayMs?: number
  /** Predicate deciding whether a caught error is transient/retryable. */
  shouldRetry?: (error: unknown, attempt: number) => boolean
  /** Optional custom sleep function (injectable in tests). */
  sleep?: (ms: number) => Promise<void>
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function isTransientError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { status?: number; statusCode?: number; code?: string; name?: string }
  if (e.name === 'AbortError' || e.name === 'TimeoutError') return true
  const status = e.status ?? e.statusCode
  if (typeof status === 'number') {
    return status === 408 || status === 429 || (status >= 500 && status <= 599)
  }
  if (typeof e.code === 'string') {
    return ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN'].includes(e.code)
  }
  return false
}

/**
 * Executes `fn` with exponential backoff and full jitter:
 * `delay = random(0, min(maxDelayMs, baseDelayMs * 2^(attempt - 1)))`
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3)
  const baseDelayMs = options.baseDelayMs ?? 250
  const maxDelayMs = options.maxDelayMs ?? 5000
  const shouldRetry = options.shouldRetry ?? isTransientError
  const sleep = options.sleep ?? defaultSleep

  let lastError: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn(attempt)
    } catch (error) {
      lastError = error
      if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
        throw error
      }
      const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1))
      const delayMs = Math.round(Math.random() * cap)
      await sleep(delayMs)
    }
  }
  throw lastError
}

export type CircuitState = 'closed' | 'open' | 'half_open'

export interface CircuitBreakerOptions {
  /** Consecutive failures required to trip the circuit open. Default: 5. */
  failureThreshold?: number
  /** How long the circuit stays open before allowing a probe request. Default: 30_000ms. */
  resetTimeoutMs?: number
  /** Injectable clock for deterministic tests. */
  now?: () => number
}

export class CircuitOpenError extends Error {
  constructor(name: string) {
    super(`Circuit breaker "${name}" is open`)
    this.name = 'CircuitOpenError'
  }
}

export class CircuitBreaker {
  private readonly name: string
  private readonly failureThreshold: number
  private readonly resetTimeoutMs: number
  private readonly now: () => number

  private state: CircuitState = 'closed'
  private consecutiveFailures = 0
  private openedAt = 0

  constructor(name: string, options: CircuitBreakerOptions = {}) {
    this.name = name
    this.failureThreshold = Math.max(1, options.failureThreshold ?? 5)
    this.resetTimeoutMs = Math.max(1000, options.resetTimeoutMs ?? 30_000)
    this.now = options.now ?? (() => Date.now())
  }

  getState(): CircuitState {
    if (this.state === 'open' && this.now() - this.openedAt >= this.resetTimeoutMs) {
      return 'half_open'
    }
    return this.state
  }

  reset(): void {
    this.state = 'closed'
    this.consecutiveFailures = 0
    this.openedAt = 0
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const current = this.getState()
    if (current === 'open') {
      throw new CircuitOpenError(this.name)
    }
    if (current === 'half_open') {
      this.state = 'half_open'
    }

    try {
      const result = await fn()
      this.consecutiveFailures = 0
      this.state = 'closed'
      return result
    } catch (error) {
      this.consecutiveFailures++
      if (this.state === 'half_open' || this.consecutiveFailures >= this.failureThreshold) {
        this.state = 'open'
        this.openedAt = this.now()
      }
      throw error
    }
  }
}
