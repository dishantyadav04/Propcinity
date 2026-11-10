'use server';

import { createServerSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase-server';
import { deleteAccount } from '@/lib/account-deletion';

export async function deleteUserAccount() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase client not initialized');
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    throw new Error('Not authenticated');
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    throw new Error('Admin client not initialized');
  }

  const result = await deleteAccount(admin, user.id);

  // Self-service deletion is not an admin action, but the audit trail should
  // still show that the account was removed.
  await admin.from('admin_audit_log').insert({
    actor_name: 'Account deletion',
    action: 'user.self_deleted',
    entity_type: 'user',
    entity_id: user.id,
    summary: 'User deleted their own account',
    meta: {
      leadsAnonymized: result.leadsAnonymized,
      posthog: result.posthog,
    },
  });

  return { success: true, leadsAnonymized: result.leadsAnonymized };
}
