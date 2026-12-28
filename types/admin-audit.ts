/** Entities that can appear in the append-only admin audit log. */
export const AUDIT_ENTITY_TYPES = [
  'lead',
  'advisor',
  'setting',
  'project',
  'blog',
  'builder',
  'city',
  'locality',
  'contact',
  'user',
  'bank',
  'loan_product',
  'loan_application',
  'rera_dossier',
  'landmark',
] as const

export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number]

export type AuditTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

export interface AdminAuditEntry {
  id: string
  created_at: string
  actor_id: string | null
  actor_name: string
  action: string
  entity_type: AuditEntityType
  entity_id: string | null
  summary: string
  meta: Record<string, unknown>
}

export interface AdminAuditResponse {
  entries: AdminAuditEntry[]
  total: number
  page: number
  limit: number
}
