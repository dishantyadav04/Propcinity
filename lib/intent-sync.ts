import { createClient } from '@/lib/supabase';
import { pushIntent, rebuildIntentFromRow, stampIntent } from '@/lib/cloud-sync';

/**
 * Kept for existing callers. Real cross-device logic lives in lib/cloud-sync.ts
 * (newest change wins). Do NOT call this on every page visit: it would overwrite a newer
 * intent saved on another device with this device's older copy.
 */
export async function syncIntentToSupabase(intent: Record<string, any>): Promise<void> {
  await pushIntent(intent.updatedAt ? intent : stampIntent(intent));
}

/**
 * Fetches the user's COMPLETE intent from Supabase (columns + intent_data merged).
 * Returns null if not found or on error.
 */
export async function fetchIntentFromSupabase(): Promise<Record<string, any> | null> {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const { data, error } = await supabase
      .from('user_intents')
      .select('intent_data, budget_min, budget_max, city, bhk_types, purpose, timeline, work_location, updated_at')
      .eq('user_id', session.user.id)
      .maybeSingle();

    if (error || !data) return null;
    return rebuildIntentFromRow(data);
  } catch {
    return null;
  }
}
