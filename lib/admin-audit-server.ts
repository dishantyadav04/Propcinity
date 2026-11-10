import type { AuditEntityType } from '@/types/admin-audit'
import type { AuditDiff } from '@/lib/audit'
import { AUDIT_DIFF_META_KEY, AUDIT_IP_META_KEY, sanitizeAuditMeta } from '@/lib/audit'
import { getActor, type Actor } from '@/lib/lead-crm'
import { getClientIp } from '@/lib/rate-limit'
import { createAdminSupabaseClient } from '@/lib/supabase-server'

type AuditInput = {
  action: string
  entityType: AuditEntityType
  entityId?: string | null
  summary: string
  meta?: Record<string, unknown>
  /** Field-level changes, redacted/clipped by shallowDiff. */
  diff?: AuditDiff | null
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
    const meta = sanitizeAuditMeta({
      ...(entry.meta ?? {}),
      [AUDIT_IP_META_KEY]: getClientIp(request),
    }) as Record<string, unknown>
    if (entry.diff && Object.keys(entry.diff).length > 0) {
      meta[AUDIT_DIFF_META_KEY] = entry.diff
    }

    const { error } = await supabase.from('admin_audit_log').insert({
      actor_id: resolved.id,
      actor_name: resolved.name,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      summary: entry.summary.slice(0, 500),
      meta,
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
