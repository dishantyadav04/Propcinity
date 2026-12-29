import { z } from 'zod'
import { AUDIT_ENTITY_TYPES, type AuditEntityType, type AuditTone } from '@/types/admin-audit'

/** Shared by the API route and the activity page's URL state. */
export const AUDIT_QUERY_DEFAULTS = {
  page: '1',
  limit: '25',
  entity: 'all',
  actor: 'all',
  q: '',
} as const

function blankToUndefined(value: unknown) {
  if (value === '' || value === null || value === undefined) return undefined
  return value
}

export const auditQuerySchema = z.object({
  page: z.preprocess(
    (value) => (value === '' || value === undefined ? 1 : value),
    z.coerce.number().int().min(1).max(10_000),
  ),
  limit: z.preprocess(
    (value) => (value === '' || value === undefined ? 25 : value),
    z.coerce.number().int().min(1).max(100),
  ),
  entity: z.preprocess(blankToUndefined, z.enum(AUDIT_ENTITY_TYPES).optional()),
  actor: z.preprocess(blankToUndefined, z.union([z.literal('none'), z.string().uuid()]).optional()),
  q: z.preprocess(blankToUndefined, z.string().trim().max(120).optional()),
})

export type AuditQuery = z.infer<typeof auditQuerySchema>

const ENTITY_LABELS: Record<AuditEntityType, string> = {
  lead: 'Lead',
  advisor: 'Advisor',
  setting: 'Setting',
  project: 'Project',
  blog: 'Blog',
  builder: 'Builder',
  city: 'City',
  locality: 'Locality',
  contact: 'Contact',
  user: 'User',
  bank: 'Bank',
  loan_product: 'Loan product',
  loan_application: 'Loan application',
  rera_dossier: 'RERA dossier',
  landmark: 'Landmark',
}

const VERB_TONES: Record<string, AuditTone> = {
  created: 'success',
  updated: 'primary',
  deleted: 'danger',
  deactivated: 'warning',
  replied: 'primary',
  published: 'success',
  unpublished: 'warning',
}

export function auditEntityLabel(entity: string): string {
  return ENTITY_LABELS[entity as AuditEntityType] ?? 'Record'
}

/** "project.deleted" -> "project · deleted" pieces used by the table. */
export function auditActionVerb(action: string): string {
  const [, ...rest] = action.split('.')
  const verb = rest.length > 0 ? rest.join('.') : action
  return verb.replace(/_/g, ' ')
}

export function auditActionTone(action: string): AuditTone {
  const verb = auditActionVerb(action)
  const first = verb.split(' ')[0]
  return VERB_TONES[first] ?? 'neutral'
}

export function auditEntityHref(
  entity: string,
  entityId: string | null,
): string | null {
  if (!entityId) return null
  if (entity === 'lead') return `/leads?view=all&scope=all&lead=${encodeURIComponent(entityId)}`
  return null
}

export function auditSearchTerm(value: string): string {
  // Keep the PostgREST `or` filter syntax intact: structural delimiters, quotes,
  // backslashes, and LIKE wildcards cannot inject clauses or widen matches.
  return value.replace(/[\u0000-\u001f\u007f,"'()%_*\\]/g, ' ').replace(/\s+/g, ' ').trim()
}
