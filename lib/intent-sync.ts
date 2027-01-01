import { createClient } from '@/lib/supabase';
import {
  pushIntent,
  rebuildIntentFromRow,
  stampIntent,
  type IntentInput,
  type RebuiltIntent,
} from '@/lib/cloud-sync';

/**
 * Kept for existing callers. Real cross-device logic lives in lib/cloud-sync.ts
 * (newest change wins). Do NOT call this on every page visit: it would overwrite a newer
 * intent saved on another device with this device's older copy.
 */
export async function syncIntentToSupabase(
  intent: IntentInput | Record<string, unknown>
): Promise<void> {
  const hasUpdatedAt = Boolean((intent as IntentInput).updatedAt);
  await pushIntent(hasUpdatedAt ? intent : stampIntent(intent));
}

/**
 * Fetches the user's COMPLETE intent from Supabase (columns + intent_data merged).
 * Returns null if not found or on error.
 */
export async function fetchIntentFromSupabase(): Promise<RebuiltIntent | null> {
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
