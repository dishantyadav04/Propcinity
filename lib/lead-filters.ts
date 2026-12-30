import type { SupabaseClient } from '@supabase/supabase-js'
import { ACTIVE_STATUSES, CLOSED_STATUSES } from '@/lib/lead-crm'
import { sanitizePostgrestSearch } from '@/lib/postgrest-sanitize'

export type LeadSelectQuery = ReturnType<ReturnType<SupabaseClient['from']>['select']>

/** A lead is stale when it has had no contact for this long and nothing is scheduled. */
export const STALE_AFTER_DAYS = 7

export function staleCutoffIso(now = new Date()): string {
  const cutoff = new Date(now)
  cutoff.setUTCDate(cutoff.getUTCDate() - STALE_AFTER_DAYS)
  return cutoff.toISOString()
}

function dayBounds(now = new Date()) {
  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)
  return { start: start.toISOString(), end: end.toISOString() }
}

/**
 * Single filter contract for list, CSV and selected-row exports.
 * `status` overrides `scope` so a saved closed-status filter is not cancelled
 * by the default active scope.
 */
export function applyLeadFilters(query: LeadSelectQuery, searchParams: URLSearchParams): LeadSelectQuery {
  let next = query
  const now = new Date()

  const search = sanitizePostgrestSearch(searchParams.get('search'))
  if (search) {
    const digits = search.replace(/\D/g, '')
    const parts = [
      `name.ilike.%${search}%`,
      `phone.ilike.%${search}%`,
      `email.ilike.%${search}%`,
      `booking_ref.ilike.%${search}%`,
    ]
    if (digits.length >= 3) parts.push(`phone_normalized.ilike.%${digits}%`)
    next = next.or(parts.join(','))
  }

  const status = searchParams.get('status') ?? ''
  if (status) {
    const statuses = status.split(',').map((value) => value.trim()).filter(Boolean)
    if (statuses.length > 0) next = next.in('status', statuses)
  } else {
    const scope = searchParams.get('scope') ?? 'active'
    if (scope === 'active') next = next.in('status', [...ACTIVE_STATUSES])
    if (scope === 'closed') next = next.in('status', [...CLOSED_STATUSES])
  }

  const intent = searchParams.get('intent') ?? ''
  if (intent) next = next.eq('intent_label', intent)

  const journey = searchParams.get('journey') ?? ''
  if (journey) {
    next = next.eq('journey_stage', journey)
    // Cancelled consultations stay in the CRM but leave the active view.
    if (journey === 'consultation_requested') {
      next = next.is('cancelled_at', null).in('status', [...ACTIVE_STATUSES])
    }
  }

  const assigned = searchParams.get('assigned') ?? ''
  if (assigned === 'unassigned') next = next.is('assigned_to', null)
  else if (assigned) next = next.eq('assigned_to', assigned)

  const followUp = searchParams.get('followUp') ?? ''
  if (followUp === 'overdue') {
    next = next.not('next_follow_up_at', 'is', null).lt('next_follow_up_at', now.toISOString())
  } else if (followUp === 'today') {
    const { start, end } = dayBounds(now)
    next = next.gte('next_follow_up_at', start).lt('next_follow_up_at', end)
  } else if (followUp === 'due') {
    // Overdue plus everything due before the end of today.
    const { end } = dayBounds(now)
    next = next.not('next_follow_up_at', 'is', null).lt('next_follow_up_at', end)
  } else if (followUp === 'week') {
    const week = new Date(now)
    week.setUTCDate(week.getUTCDate() + 7)
    next = next.gte('next_follow_up_at', now.toISOString()).lte('next_follow_up_at', week.toISOString())
  } else if (followUp === 'none') {
    next = next.is('next_follow_up_at', null)
  }

  if (searchParams.get('uncontacted') === '1') {
    next = next.is('first_contacted_at', null)
  }

  if (searchParams.get('stale') === '1') {
    // Created more than a week ago, nothing scheduled, and never contacted or
    // not contacted in the last week. Leads with a future follow-up are not stale.
    const cutoff = staleCutoffIso(now)
    next = next
      .lt('created_at', cutoff)
      .is('next_follow_up_at', null)
      .or(`last_contacted_at.is.null,last_contacted_at.lt.${cutoff}`)
  }

  const project = searchParams.get('project') ?? ''
  if (project) next = next.eq('project_id', project)

  const city = searchParams.get('city') ?? ''
  if (city) next = next.eq('city', city)

  const from = searchParams.get('from') ?? ''
  if (from) next = next.gte('created_at', from)

  const to = searchParams.get('to') ?? ''
  if (to) next = next.lte('created_at', to)

  const user = searchParams.get('user') ?? ''
  if (user) next = next.eq('user_id', user)

  const ids = searchParams.get('ids') ?? ''
  if (ids) {
    const parsed = ids.split(',').map((id) => id.trim()).filter(Boolean)
    if (parsed.length > 0) next = next.in('id', parsed)
  }

  return next
}

export function applyLeadSort(query: LeadSelectQuery, sort: string): LeadSelectQuery {
  switch (sort) {
    case 'newest':
      return query.order('created_at', { ascending: false })
    case 'oldest':
      return query.order('created_at', { ascending: true })
    case 'score':
      return query.order('intent_score', { ascending: false, nullsFirst: false })
    case 'follow_up':
      return query.order('next_follow_up_at', { ascending: true, nullsFirst: false })
    case 'last_contacted':
      return query.order('last_contacted_at', { ascending: false, nullsFirst: false })
    case 'priority':
    default:
      // Active scopes are already filtered, so intent score is the strongest
      // signal for what the team should work next.
      return query
        .order('intent_score', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: true })
  }
}
