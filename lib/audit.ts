/**
 * Field-level audit diffs.
 *
 * Audit rows live in `admin_audit_log`; the diff is stored under
 * `meta.diff` as `{ field: [before, after] }`. Keeping this pure makes the
 * redaction and clipping rules unit-testable.
 */

export type AuditDiff = Record<string, [unknown, unknown]>

export const AUDIT_DIFF_META_KEY = 'diff'
export const AUDIT_IP_META_KEY = 'ip'

const MAX_VALUE_LENGTH = 200

/** Keys whose values must never reach the audit log. */
const REDACTED_KEYS = new Set([
  'name',
  'phone',
  'phone_normalized',
  'email',
  'password',
  'token',
])

/** Phone/email columns added by lead and account flows. */
const REDACTED_SUFFIXES = ['_phone', '_email', '_password', '_token']

export function isRedactedAuditKey(key: string): boolean {
  if (REDACTED_KEYS.has(key)) return true
  return REDACTED_SUFFIXES.some((suffix) => key.endsWith(suffix))
}

/**
 * Turn a value into something compact and safe for JSON storage:
 * long strings are clipped, arrays and objects are summarised.
 */
export function clipAuditValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.length > MAX_VALUE_LENGTH ? `${value.slice(0, MAX_VALUE_LENGTH)}…` : value
  }
  if (Array.isArray(value)) return `[array:${value.length}]`
  if (value && typeof value === 'object') return '[object]'
  return value
}

/**
 * Changed top-level fields only. Unchanged fields are omitted, PII values are
 * replaced by `[redacted]`, and long values are clipped.
 */
export function shallowDiff(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): AuditDiff {
  const out: AuditDiff = {}
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])

  for (const key of keys) {
    const previous = before?.[key]
    const next = after?.[key]
    if (JSON.stringify(previous) === JSON.stringify(next)) continue

    out[key] = isRedactedAuditKey(key)
      ? ['[redacted]', '[redacted]']
      : [clipAuditValue(previous), clipAuditValue(next)]
  }

  return out
}

/** Read the diff back out of an audit row's meta JSON. */
export function auditDiff(meta: Record<string, unknown> | null | undefined): AuditDiff {
  const value = meta?.[AUDIT_DIFF_META_KEY]
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as AuditDiff
}

/** Read the recorded client IP from an audit row's meta JSON. */
export function auditIp(meta: Record<string, unknown> | null | undefined): string | null {
  const value = meta?.[AUDIT_IP_META_KEY]
  return typeof value === 'string' && value.trim() ? value : null
}

/**
 * Apply the same redaction/clipping rules to a whole audit meta object.
 * Nested objects are walked so `meta: { patch: { phone } }` cannot leak PII.
 */
export function sanitizeAuditMeta(
  value: unknown,
  key = '',
): unknown {
  if (key && isRedactedAuditKey(key)) return '[redacted]'
  if (Array.isArray(value)) return value.map((item) => sanitizeAuditMeta(item))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([childKey, child]) => [
        childKey,
        sanitizeAuditMeta(child, childKey),
      ]),
    )
  }
  return clipAuditValue(value)
}

/** Human-readable cell for a diff value. */
export function formatAuditValue(value: unknown): string {
  if (value === undefined) return '—'
  if (value === null) return 'null'
  if (typeof value === 'string') return value.length > 0 ? value : '""'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}
