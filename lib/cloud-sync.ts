// Cross-device sync for the two things that decide what a user sees:
//   1. their preferences ("intent")      → table user_intents
//   2. Dashboard adds / removals ("picks") → table user_dashboard_picks
//
// Both used to live only in each browser's localStorage, so phone and desktop drifted apart
// (different Match % and different Dashboards). Rule: the NEWEST change wins, judged by an
// ISO timestamp stored next to the data on every device.

import { createClient } from '@/lib/supabase'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import type { UserIntent } from '@/types/user'
import {
  FINANCE_EVENT,
  isFinanceReady,
  normalizeFinance,
  readFinance,
  readFinanceSyncOptIn,
  writeFinanceSyncOptIn,
  type StoredFinance,
} from '@/lib/finance-profile'

export const INTENT_EVENT = 'intentUpdated'
const PICKS_EVENT = 'curatedUpdated' // same event the Dashboard / Explore already listen to

const ts = (v: unknown): number => {
  const n = typeof v === 'string' ? Date.parse(v) : NaN
  return Number.isFinite(n) ? n : 0
}

async function getUserId(): Promise<string | null> {
  try {
    // getSession reads the local session (no network round trip); RLS still protects the data
    const { data } = await createClient().auth.getSession()
    return data.session?.user?.id ?? null
  } catch {
    return null
  }
}

// ─── Intent (preferences) ──────────────────────────────────────────────────

const LOCAL_ONLY_KEYS = ['name', 'phone', 'email'] as const

function adoptRemote(local: Record<string, unknown>, remote: Record<string, unknown>): Record<string, unknown> {
  const keep: Record<string, unknown> = {}
  for (const key of LOCAL_ONLY_KEYS) {
    if (local[key] !== undefined && remote[key] === undefined) keep[key] = local[key]
  }
  return { ...keep, ...remote }
}

export type IntentInput = Partial<Omit<UserIntent, 'budget' | 'purpose' | 'timeline'>> & {
  budget?: { min?: number | null; max?: number | null; isOpenMax?: boolean } | null
  purpose?: string | null
  timeline?: string | null
  updatedAt?: string | null
}

export interface RebuiltIntent extends Partial<UserIntent> {
  budget: UserIntent['budget']
  updatedAt?: string
  [key: string]: unknown
}

export interface UserIntentRow {
  intent_data?: unknown
  budget_min?: number | null
  budget_max?: number | null
  city?: string | null
  bhk_types?: string[] | null
  purpose?: string | null
  timeline?: string | null
  work_location?: string | null
  updated_at?: string | null
  [key: string]: unknown
}

interface DashboardPicksRow {
  curated_ids?: string[] | null
  rejected_ids?: string[] | null
  updated_at?: string | null
}

/** Stamp an intent with "last edited now". Call this every time the user changes preferences. */
export function stampIntent<T extends object>(intent: T): T & { updatedAt: string } {
  return { ...intent, updatedAt: new Date().toISOString() }
}

/**
 * Rebuild the full intent from a user_intents row.
 * Onboarding stored budget / city / BHK / purpose / timeline in separate COLUMNS and only
 * a few fields in intent_data, so a device that pulled intent_data alone got an incomplete
 * intent (→ different Match %). Columns fill the gaps; a complete intent_data wins.
 */
export function rebuildIntentFromRow(row: UserIntentRow): RebuiltIntent {
  const data =
    row.intent_data && typeof row.intent_data === 'object'
      ? (row.intent_data as Record<string, unknown>)
      : {}
  const fromColumns: Record<string, unknown> = {}
  if (row.city) { fromColumns.city = row.city; fromColumns.location = String(row.city).toLowerCase() }
  if (Array.isArray(row.bhk_types) && row.bhk_types.length) fromColumns.bhkType = row.bhk_types
  if (row.purpose) fromColumns.purpose = row.purpose
  if (row.timeline) fromColumns.timeline = row.timeline
  if (row.work_location != null) fromColumns.workLocation = row.work_location
  if (row.budget_min != null || row.budget_max != null) {
    fromColumns.budget = {
      min: Number(row.budget_min ?? 0),
      max: Number(row.budget_max ?? 0),
      isOpenMax: row.budget_max == null,
    }
  }
  const merged: Record<string, unknown> = { ...fromColumns, ...data }
  merged.updatedAt = data.updatedAt ?? row.updated_at ?? undefined
  return merged as RebuiltIntent
}

export async function pushIntent(intent: IntentInput | Record<string, unknown>): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false
  const data = intent as IntentInput
  try {
    const { error } = await createClient().from('user_intents').upsert(
      {
        user_id: userId,
        intent_data: intent, // the FULL intent, same shape as localStorage
        budget_min: data.budget?.min ?? null,
        budget_max: data.budget?.isOpenMax ? null : (data.budget?.max ?? null),
        city: data.city ?? null,
        bhk_types: data.bhkType ?? [],
        purpose: data.purpose ?? null,
        timeline: data.timeline ?? null,
        work_location: data.workLocation ?? null,
        updated_at: data.updatedAt ?? new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    return !error
  } catch {
    // localStorage still works; the next sync retries
    return false
  }
}

export type SyncResult = 'none' | 'same' | 'adopted' | 'pushed'

export async function reconcileIntent(): Promise<SyncResult> {
  const userId = await getUserId()
  if (!userId) return 'none'

  const local = storage.get<Record<string, unknown> | null>(STORAGE_KEYS.USER_INTENT, null)
  let row: UserIntentRow | null = null
  try {
    const { data, error } = await createClient()
      .from('user_intents')
      .select('intent_data, budget_min, budget_max, city, bhk_types, purpose, timeline, work_location, updated_at')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) return 'none'
    row = (data as UserIntentRow | null) ?? null
  } catch {
    return 'none'
  }

  const remote = row ? rebuildIntentFromRow(row) : null

  if (!remote && !local) return 'none'

  if (!remote && local) {
    const stamped = local.updatedAt ? local : stampIntent(local)
    const pushed = await pushIntent(stamped)
    if (!local.updatedAt) storage.set(STORAGE_KEYS.USER_INTENT, stamped)
    return pushed ? 'pushed' : 'none'
  }

  if (remote && !local) {
    storage.set(STORAGE_KEYS.USER_INTENT, remote)
    window.dispatchEvent(new Event(INTENT_EVENT))
    return 'adopted'
  }

  const localTs = ts(local!.updatedAt)
  const remoteTs = ts(remote!.updatedAt)

  if (localTs === 0) {
    // Legacy device (never stamped): remote values win, local-only fields (name, phone…) are kept
    const merged = stampIntent({ ...local!, ...remote! })
    storage.set(STORAGE_KEYS.USER_INTENT, merged)
    await pushIntent(merged)
    window.dispatchEvent(new Event(INTENT_EVENT))
    return 'adopted'
  }
  if (remoteTs > localTs) {
    storage.set(STORAGE_KEYS.USER_INTENT, adoptRemote(local!, remote!))
    window.dispatchEvent(new Event(INTENT_EVENT))
    return 'adopted'
  }
  if (localTs > remoteTs) {
    return (await pushIntent(local!)) ? 'pushed' : 'none'
  }
  return 'same'
}

// ─── Dashboard picks (added / removed projects) ────────────────────────────

/** Mark the local picks as "changed now". Call after every add / remove / restore. */
export function touchPicks(): void {
  storage.set(STORAGE_KEYS.PICKS_UPDATED_AT, new Date().toISOString())
}

let pushTimer: ReturnType<typeof setTimeout> | null = null

/** Debounced upload of the local picks (many quick taps → one request). */
export function schedulePicksPush(): void {
  if (typeof window === 'undefined') return
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => { void pushPicks() }, 800)
}

async function pushPicks(): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false
  const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, [])
  const rejected = storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, [])
  const stamp = storage.get<string | null>(STORAGE_KEYS.PICKS_UPDATED_AT, null) ?? new Date().toISOString()
  try {
    const { error } = await createClient().from('user_dashboard_picks').upsert(
      { user_id: userId, curated_ids: curated, rejected_ids: rejected, updated_at: stamp },
      { onConflict: 'user_id' }
    )
    return !error
  } catch {
    // retried on the next change / sync
    return false
  }
}

export async function reconcilePicks(): Promise<SyncResult> {
  const userId = await getUserId()
  if (!userId) return 'none'

  const localCurated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, [])
  const localRejected = storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, [])
  const localStamp = storage.get<string | null>(STORAGE_KEYS.PICKS_UPDATED_AT, null)

  let row: DashboardPicksRow | null = null
  try {
    const { data, error } = await createClient()
      .from('user_dashboard_picks')
      .select('curated_ids, rejected_ids, updated_at')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) return 'none' // table not created yet, offline, etc. — local keeps working
    row = (data as DashboardPicksRow | null) ?? null
  } catch {
    return 'none' // table not created yet, offline, etc. — local keeps working
  }

  if (!row) {
    if (localCurated.length === 0 && localRejected.length === 0) return 'none'
    if (!localStamp) touchPicks()
    return (await pushPicks()) ? 'pushed' : 'none'
  }

  const remoteCurated: string[] = row.curated_ids ?? []
  const remoteRejected: string[] = row.rejected_ids ?? []
  const remoteTs = ts(row.updated_at)
  const localTs = ts(localStamp)

  const adopt = (curated: string[], rejected: string[], stamp: string) => {
    storage.set(STORAGE_KEYS.CURATED_IDS, curated)
    storage.set(STORAGE_KEYS.REJECTED_IDS, rejected)
    storage.set(STORAGE_KEYS.PICKS_UPDATED_AT, stamp)
    window.dispatchEvent(new Event(PICKS_EVENT))
  }

  if (localTs === 0) {
    // Legacy device with picks that were never synced: keep both sides (union), then upload
    const curated = Array.from(new Set([...remoteCurated, ...localCurated]))
    const rejected = Array.from(new Set([...remoteRejected, ...localRejected])).filter((id) => !curated.includes(id))
    const stamp = new Date().toISOString()
    adopt(curated, rejected, stamp)
    await pushPicks()
    return 'adopted'
  }
  if (remoteTs > localTs) {
    adopt(remoteCurated, remoteRejected, row.updated_at ?? new Date().toISOString())
    return 'adopted'
  }
  if (localTs > remoteTs) {
    return (await pushPicks()) ? 'pushed' : 'none'
  }
  return 'same'
}

// ─── Personal Finance Profile (opt-in only) ────────────────────────────────

let financePushTimer: ReturnType<typeof setTimeout> | null = null

export function scheduleFinancePush(): void {
  if (typeof window === 'undefined') return
  if (!readFinanceSyncOptIn()) return
  if (financePushTimer) clearTimeout(financePushTimer)
  financePushTimer = setTimeout(() => {
    if (!readFinanceSyncOptIn()) return
    const current = readFinance()
    if (isFinanceReady(current)) void pushFinance(current)
  }, 800)
}

export async function pushFinance(finance: StoredFinance): Promise<boolean> {
  const userId = await getUserId()
  if (!userId) return false
  if (!readFinanceSyncOptIn()) return false
  if (!isFinanceReady(finance)) return false

  const stamp = finance.updatedAt ?? new Date().toISOString()
  const payload = normalizeFinance({ ...finance, updatedAt: stamp })

  try {
    const { error } = await createClient()
      .from('user_finance_profiles')
      .upsert(
        {
          user_id: userId,
          finance_data: payload,
          consent_at: stamp,
          updated_at: stamp,
        },
        { onConflict: 'user_id' },
      )
    return !error
  } catch {
    return false
  }
}

export async function deleteRemoteFinance(): Promise<boolean> {
  if (financePushTimer) {
    clearTimeout(financePushTimer)
    financePushTimer = null
  }
  const userId = await getUserId()
  if (!userId) return false
  try {
    const { error } = await createClient()
      .from('user_finance_profiles')
      .delete()
      .eq('user_id', userId)
    return !error
  } catch {
    return false
  }
}

/**
 * Reconcile opt-in personal finance details on sign-in / focus.
 * - If a remote row exists, the user previously opted in: newest `updatedAt` wins.
 * - If no remote row exists, nothing is uploaded unless the user explicitly opted in.
 */
export async function reconcileFinance(): Promise<SyncResult> {
  const userId = await getUserId()
  if (!userId) return 'none'

  let row: { finance_data?: unknown; updated_at?: string | null } | null = null
  try {
    const { data, error } = await createClient()
      .from('user_finance_profiles')
      .select('finance_data, updated_at')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) return 'none'
    row = data ?? null
  } catch {
    return 'none'
  }

  const localRaw = storage.get<unknown>(STORAGE_KEYS.FINANCE, null)
  const local = localRaw ? normalizeFinance(localRaw) : null
  const localReady = Boolean(local && isFinanceReady(local))

  if (!row) {
    if (!readFinanceSyncOptIn() || !local || !localReady) return 'none'
    const stamped = local.updatedAt ? local : normalizeFinance({ ...local, updatedAt: new Date().toISOString() })
    if (!local.updatedAt) storage.set(STORAGE_KEYS.FINANCE, stamped)
    return (await pushFinance(stamped)) ? 'pushed' : 'none'
  }

  // A remote row exists, meaning this account opted into saving finance details.
  if (!readFinanceSyncOptIn()) writeFinanceSyncOptIn(true)

  const remoteData =
    row.finance_data && typeof row.finance_data === 'object'
      ? (row.finance_data as Record<string, unknown>)
      : {}
  const remote = normalizeFinance({
    ...remoteData,
    updatedAt: typeof remoteData.updatedAt === 'string' ? remoteData.updatedAt : row.updated_at ?? undefined,
  })

  if (!local || !localReady) {
    storage.set(STORAGE_KEYS.FINANCE, remote)
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(FINANCE_EVENT))
    return 'adopted'
  }

  const localTs = ts(local.updatedAt)
  const remoteTs = ts(remote.updatedAt)

  if (remoteTs > localTs) {
    storage.set(STORAGE_KEYS.FINANCE, remote)
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(FINANCE_EVENT))
    return 'adopted'
  }
  if (localTs > remoteTs) {
    return (await pushFinance(local)) ? 'pushed' : 'none'
  }
  return 'same'
}

export async function syncAll(): Promise<void> {
  await Promise.all([reconcileIntent(), reconcilePicks(), reconcileFinance()])
}
