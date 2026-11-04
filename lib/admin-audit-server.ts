import type { AuditEntityType } from '@/types/admin-audit'
import { getActor, type Actor } from '@/lib/lead-crm'
import { createAdminSupabaseClient } from '@/lib/supabase-server'

type AuditInput = {
  action: string
  entityType: AuditEntityType
  entityId?: string | null
  summary: string
  meta?: Record<string, unknown>
}

/**
 * Append an entry to the admin audit log. Auditing must never break the
 * mutation it describes, so every failure is logged and swallowed.
 *
 * Pass `actor` when the route already resolved one (lead mutations) to avoid
 * a second advisor lookup.
 */
export async function logAdminAction(
  request: Request,
  entry: AuditInput,
  actor?: Actor,
): Promise<void> {
  try {
    const supabase = createAdminSupabaseClient()
    if (!supabase) return

    const resolved = actor ?? await getActor(request, supabase)
    const { error } = await supabase.from('admin_audit_log').insert({
      actor_id: resolved.id,
      actor_name: resolved.name,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      summary: entry.summary.slice(0, 500),
      meta: entry.meta ?? {},
    })

    if (error) {
      console.error('[admin-audit] insert failed:', error.message)
    }
  } catch (error) {
    console.error('[admin-audit] insert failed:', error)
  }
}

export function auditLeadName(lead: Record<string, unknown>): string {
  const name = lead.name
  return typeof name === 'string' && name.trim() ? name.trim() : 'lead'
}
