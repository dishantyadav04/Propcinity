import type { SupabaseClient } from '@supabase/supabase-js'
import { buildPostHogDistinctIds, deletePostHogPerson, type PostHogDeleteResult } from '@/lib/posthog-delete'

export type AccountDeletionResult = {
  leadsAnonymized: number
  posthog: PostHogDeleteResult
}

/**
 * Scrub everything the buyer owns, then remove the auth user. Leads are kept
 * as anonymized rows (7-year retention) — see the delete_user_data migration.
 *
 * Only call this with a service-role Supabase client.
 */
export async function deleteAccount(
  admin: SupabaseClient,
  userId: string,
): Promise<AccountDeletionResult> {
  const { data: profile } = await admin
    .from('user_profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle()

  // Explicitly clear any consent-shared finance summaries on this user's leads
  // before detaching user_id inside delete_user_data.
  const { error: financeClearError } = await admin
    .from('leads')
    .update({ finance_snapshot: null, finance_consent_at: null })
    .eq('user_id', userId)
  if (financeClearError) throw new Error(financeClearError.message)

  const { data, error } = await admin.rpc('delete_user_data', { target_user_id: userId })
  if (error) throw new Error(error.message)

  const counts = (data ?? {}) as Record<string, number>
  const posthog = await deletePostHogPerson(
    buildPostHogDistinctIds(userId, [profile?.email as string | undefined]),
  )

  const { error: authError } = await admin.auth.admin.deleteUser(userId)
  if (authError && !/not found/i.test(authError.message)) throw authError

  return {
    leadsAnonymized: Number(counts.leads_anonymized ?? 0),
    posthog,
  }
}
