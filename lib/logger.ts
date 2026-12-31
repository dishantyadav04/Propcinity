/**
 * Structured JSON logger with automatic PII & secret redaction.
 * - Emits single-line JSON in production for log aggregators (Vercel / Datadog / Axiom).
 * - Emits concise readable lines in development.
 * - Recursively redacts sensitive keys (passwords, tokens, cookies, phones, emails, OTPs)
 *   and scrubs inline Bearer tokens / JWTs before anything reaches stdout/stderr.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogFields {
  requestId?: string
  route?: string
  durationMs?: number
  status?: number
  errorCode?: string
  [key: string]: unknown
}

const REDACTED = '[REDACTED]'

const SENSITIVE_EXACT_KEYS = new Set([
  'password',
  'pass',
  'passwd',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'authorization',
  'cookie',
  'set-cookie',
  'apikey',
  'api_key',
  'private_key',
  'totp',
  'totpcode',
  'otp',
  'phone',
  'mobile',
  'email',
  'pan',
  'aadhaar',
  'ssn',
  'credit_card',
])

const SENSITIVE_KEY_SUFFIXES = [
  '_password',
  '_secret',
  '_token',
  '_key',
  '_phone',
  '_email',
  '_otp',
  'password',
  'secret',
  'token',
]

const BEARER_RE = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi
const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase()
  if (SENSITIVE_EXACT_KEYS.has(lower)) return true
  return SENSITIVE_KEY_SUFFIXES.some((suffix) => lower.endsWith(suffix))
}

function scrubString(value: string): string {
  return value.replace(BEARER_RE, `Bearer ${REDACTED}`).replace(JWT_RE, REDACTED)
}

export function redactValue(value: unknown, key = '', depth = 0): unknown {
  if (key && isSensitiveKey(key)) return REDACTED
  if (value === null || value === undefined) return value
  if (depth > 6) return '[MaxDepth]'

  if (typeof value === 'string') {
    const scrubbed = scrubString(value)
    return scrubbed.length > 1000 ? `${scrubbed.slice(0, 1000)}…` : scrubbed
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value

  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubString(value.message),
      ...(process.env.NODE_ENV !== 'production' && value.stack
        ? { stack: scrubString(value.stack) }
        : {}),
    }
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactValue(item, '', depth + 1))
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactValue(v, k, depth + 1)
    }
    return out
  }

  return String(value)
}

function emit(level: LogLevel, msg: string, fields?: LogFields): void {
  const sanitized = fields ? (redactValue(fields) as Record<string, unknown>) : undefined
  const record = {
    ts: new Date().toISOString(),
    level,
    service: 'propcinity',
    msg: scrubString(msg),
    ...(sanitized ?? {}),
  }

  const sink =
    level === 'error'
      ? console.error
      : level === 'warn'
        ? console.warn
        : level === 'debug'
          ? console.debug
          : console.info

  if (process.env.NODE_ENV === 'production') {
    sink(JSON.stringify(record))
  } else {
    const prefix = `[${level.toUpperCase()}] ${record.msg}`
    if (sanitized && Object.keys(sanitized).length > 0) {
      sink(prefix, sanitized)
    } else {
      sink(prefix)
    }
  }
}

export const logger = {
  debug: (msg: string, fields?: LogFields) => emit('debug', msg, fields),
  info: (msg: string, fields?: LogFields) => emit('info', msg, fields),
  warn: (msg: string, fields?: LogFields) => emit('warn', msg, fields),
  error: (msg: string, fields?: LogFields) => emit('error', msg, fields),

  /** Returns a child logger bound with shared context (e.g. `requestId`, `route`). */
  child(baseFields: LogFields) {
    return {
      debug: (msg: string, fields?: LogFields) => emit('debug', msg, { ...baseFields, ...fields }),
      info: (msg: string, fields?: LogFields) => emit('info', msg, { ...baseFields, ...fields }),
      warn: (msg: string, fields?: LogFields) => emit('warn', msg, { ...baseFields, ...fields }),
      error: (msg: string, fields?: LogFields) => emit('error', msg, { ...baseFields, ...fields }),
    }
  },
}

/**
 * Convenience helper for API routes — binds `x-request-id` and `route` to every log line.
 */
export function createRequestLogger(request: Request, route: string) {
  const requestId = request.headers.get('x-request-id') ?? undefined
  return logger.child({ requestId, route })
}
