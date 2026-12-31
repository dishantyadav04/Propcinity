#!/usr/bin/env node
/**
 * Live RLS verification script against a real Supabase / staging Postgres instance.
 * Confirms that an unauthenticated `anon` client CANNOT read sensitive tables or
 * invoke restricted SECURITY DEFINER RPCs.
 *
 * Usage:
 *   NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... npm run test:rls
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_TEST_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const anonKey = process.env.SUPABASE_TEST_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!url || !anonKey || url.includes('placeholder.supabase.co')) {
  console.log('[test:rls] Skipping live RLS probes (no non-placeholder Supabase URL/key configured).')
  process.exit(0)
}

const supabase = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const RESTRICTED_TABLES = [
  'admin_users',
  'admin_recovery_codes',
  'admin_audit_log',
  'admin_settings',
  'advisors',
  'advisor_recovery_codes',
  'leads',
  'lead_activities',
  'loan_applications',
  'loan_application_events',
  'background_jobs',
  'contact_messages',
  'user_profiles',
  'user_finance_profiles',
]

let failures = 0

for (const table of RESTRICTED_TABLES) {
  const { data, error } = await supabase.from(table).select('id').limit(1)
  if (!error && Array.isArray(data) && data.length > 0) {
    console.error(`[FAIL] anon role read ${data.length} row(s) from restricted table: ${table}`)
    failures++
  } else {
    console.log(`[PASS] anon blocked from reading ${table}`)
  }
}

const { data: statsData, error: statsErr } = await supabase.rpc('get_lead_stats')
if (!statsErr && statsData) {
  console.error('[FAIL] anon role executed restricted RPC public.get_lead_stats()')
  failures++
} else {
  console.log('[PASS] anon blocked from executing public.get_lead_stats()')
}

if (failures > 0) {
  console.error(`[test:rls] ${failures} RLS check(s) failed.`)
  process.exit(1)
}

console.log('[test:rls] All live RLS boundary probes passed.')
