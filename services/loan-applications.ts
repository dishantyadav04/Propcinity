import { createAdminSupabaseClient } from '@/lib/supabase-server'
import type {
  LoanApplicationEventItem,
  LoanApplicationRecord,
  LoanApplicationStatus,
} from '@/components/loans/aggregator-types'

export class DuplicateOpenApplicationError extends Error {
  constructor(message = 'You already have an open application with this lender.') {
    super(message)
    this.name = 'DuplicateOpenApplicationError'
  }
}

export interface OfferSnapshot {
  bankName: string
  productId: string
  ratePct: number
  aprPct: number
  emi: number
  processingFee: number
  tenureMonths: number
  penalCharges: string | null
  kfsUrl: string | null
  rateAsOf: string
  matchReasons: string[]
  loanPurpose?: string
  propertyStage?: string
  propertyCity?: string
  phoneVerified?: boolean
  computedAt: string
}

export interface AdminLoanApplicationRecord extends LoanApplicationRecord {
  applicantName: string
  applicantPhone: string
  phoneVerified: boolean
  userId: string | null
}

function requireAdminClient() {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase admin client unavailable')
  return supabase
}

function mapEvent(row: Record<string, unknown>): LoanApplicationEventItem {
  return {
    id: String(row.id),
    status: String(row.status) as LoanApplicationStatus,
    note: typeof row.note === 'string' ? row.note : null,
    createdAt: String(row.created_at),
  }
}

function mapApplication(
  row: Record<string, unknown>,
  events: LoanApplicationEventItem[],
): AdminLoanApplicationRecord {
  const snapshot = (row.offer_snapshot && typeof row.offer_snapshot === 'object'
    ? row.offer_snapshot
    : {}) as Partial<OfferSnapshot>

  return {
    id: String(row.id),
    userId: typeof row.user_id === 'string' ? row.user_id : null,
    applicantName: String(row.name ?? ''),
    applicantPhone: String(row.phone ?? ''),
    phoneVerified: Boolean(snapshot.phoneVerified),
    bankName: typeof snapshot.bankName === 'string' ? snapshot.bankName : 'Lender',
    productId: typeof row.product_id === 'string' ? row.product_id : null,
    amount: Number(row.amount ?? 0),
    propertyPrice: Number(row.property_price ?? 0),
    tenureYears: Number(row.tenure_years ?? 0),
    ratePct: Number(snapshot.ratePct ?? 0),
    aprPct: Number(snapshot.aprPct ?? 0),
    emi: Number(snapshot.emi ?? 0),
    processingFee: Number(snapshot.processingFee ?? 0),
    rateAsOf: typeof snapshot.rateAsOf === 'string' ? snapshot.rateAsOf : '',
    status: String(row.status) as LoanApplicationStatus,
    consentVersion: String(row.consent_version ?? ''),
    consentAt: String(row.consent_at ?? ''),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
    events,
  }
}

export async function createLoanApplication(input: {
  userId: string | null
  productId: string
  name: string
  phone: string
  amount: number
  propertyPrice: number
  tenureYears: number
  offerSnapshot: OfferSnapshot
  consentVersion: string
  consentAt: string
}): Promise<LoanApplicationRecord> {
  const supabase = requireAdminClient()

  // Application-level check in addition to DB partial unique index `loan_applications_one_open`
  const { data: existingOpen } = await supabase
    .from('loan_applications')
    .select('id')
    .eq('phone', input.phone)
    .eq('product_id', input.productId)
    .not('status', 'in', '("disbursed","rejected","withdrawn")')
    .maybeSingle()

  if (existingOpen) {
    throw new DuplicateOpenApplicationError()
  }

  const { data, error } = await supabase
    .from('loan_applications')
    .insert({
      user_id: input.userId,
      product_id: input.productId,
      name: input.name,
      phone: input.phone,
      amount: input.amount,
      property_price: input.propertyPrice,
      tenure_years: input.tenureYears,
      offer_snapshot: input.offerSnapshot,
      status: 'submitted',
      consent_version: input.consentVersion,
      consent_at: input.consentAt,
    })
    .select(
      'id, user_id, product_id, name, phone, amount, property_price, tenure_years, offer_snapshot, status, consent_version, consent_at, created_at, updated_at',
    )
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new DuplicateOpenApplicationError()
    }
    throw new Error(error.message)
  }

  const appId = String((data as Record<string, unknown>).id)
  const { data: eventRow } = await supabase
    .from('loan_application_events')
    .insert({
      application_id: appId,
      status: 'submitted',
      note: input.offerSnapshot.phoneVerified
        ? 'Application submitted with verified mobile number and borrower consent.'
        : 'Application submitted with borrower consent (phone number unverified).',
    })
    .select('id, status, note, created_at')
    .single()

  const events = eventRow ? [mapEvent(eventRow as Record<string, unknown>)] : []
  const mapped = mapApplication(data as Record<string, unknown>, events)

  // Return borrower-safe projection
  return {
    id: mapped.id,
    bankName: mapped.bankName,
    productId: mapped.productId,
    amount: mapped.amount,
    propertyPrice: mapped.propertyPrice,
    tenureYears: mapped.tenureYears,
    ratePct: mapped.ratePct,
    aprPct: mapped.aprPct,
    emi: mapped.emi,
    processingFee: mapped.processingFee,
    rateAsOf: mapped.rateAsOf,
    status: mapped.status,
    consentVersion: mapped.consentVersion,
    consentAt: mapped.consentAt,
    createdAt: mapped.createdAt,
    updatedAt: mapped.updatedAt,
    events: mapped.events,
  }
}

/**
 * Lists loan applications owned strictly by `userId`.
 * Never queries by client-supplied phone/id without user_id ownership.
 */
export async function listUserLoanApplications(userId: string): Promise<LoanApplicationRecord[]> {
  const supabase = requireAdminClient()
  const { data, error } = await supabase
    .from('loan_applications')
    .select(
      'id, user_id, product_id, name, phone, amount, property_price, tenure_years, offer_snapshot, status, consent_version, consent_at, created_at, updated_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)

  const rows = (data ?? []) as Record<string, unknown>[]
  if (rows.length === 0) return []

  const appIds = rows.map((r) => String(r.id))
  const { data: eventsData, error: eventsErr } = await supabase
    .from('loan_application_events')
    .select('id, application_id, status, note, created_at')
    .in('application_id', appIds)
    .order('created_at', { ascending: true })

  if (eventsErr) throw new Error(eventsErr.message)

  const eventsByApp = new Map<string, LoanApplicationEventItem[]>()
  for (const row of (eventsData ?? []) as Record<string, unknown>[]) {
    const appId = String(row.application_id)
    const list = eventsByApp.get(appId) ?? []
    list.push(mapEvent(row))
    eventsByApp.set(appId, list)
  }

  return rows.map((row) => {
    const full = mapApplication(row, eventsByApp.get(String(row.id)) ?? [])
    return {
      id: full.id,
      bankName: full.bankName,
      productId: full.productId,
      amount: full.amount,
      propertyPrice: full.propertyPrice,
      tenureYears: full.tenureYears,
      ratePct: full.ratePct,
      aprPct: full.aprPct,
      emi: full.emi,
      processingFee: full.processingFee,
      rateAsOf: full.rateAsOf,
      status: full.status,
      consentVersion: full.consentVersion,
      consentAt: full.consentAt,
      createdAt: full.createdAt,
      updatedAt: full.updatedAt,
      events: full.events,
    }
  })
}

export async function adminListLoanApplications(opts?: {
  status?: LoanApplicationStatus
  search?: string
}): Promise<AdminLoanApplicationRecord[]> {
  const supabase = requireAdminClient()
  let query = supabase
    .from('loan_applications')
    .select(
      'id, user_id, product_id, name, phone, amount, property_price, tenure_years, offer_snapshot, status, consent_version, consent_at, created_at, updated_at',
    )
    .order('created_at', { ascending: false })
    .limit(200)

  if (opts?.status) {
    query = query.eq('status', opts.status)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)

  const rows = (data ?? []) as Record<string, unknown>[]
  if (rows.length === 0) return []

  const appIds = rows.map((r) => String(r.id))
  const { data: eventsData, error: eventsErr } = await supabase
    .from('loan_application_events')
    .select('id, application_id, status, note, created_at')
    .in('application_id', appIds)
    .order('created_at', { ascending: true })

  if (eventsErr) throw new Error(eventsErr.message)

  const eventsByApp = new Map<string, LoanApplicationEventItem[]>()
  for (const row of (eventsData ?? []) as Record<string, unknown>[]) {
    const appId = String(row.application_id)
    const list = eventsByApp.get(appId) ?? []
    list.push(mapEvent(row))
    eventsByApp.set(appId, list)
  }

  let mapped = rows.map((row) => mapApplication(row, eventsByApp.get(String(row.id)) ?? []))

  const term = opts?.search?.trim().toLowerCase()
  if (term) {
    mapped = mapped.filter(
      (a) =>
        a.applicantName.toLowerCase().includes(term) ||
        a.applicantPhone.includes(term) ||
        a.bankName.toLowerCase().includes(term) ||
        a.id.toLowerCase().includes(term),
    )
  }

  return mapped
}

export async function adminUpdateLoanApplication(
  id: string,
  input: { status: LoanApplicationStatus; note?: string | null },
): Promise<{ previousStatus: LoanApplicationStatus; application: AdminLoanApplicationRecord } | null> {
  const supabase = requireAdminClient()

  const { data: existing, error: fetchErr } = await supabase
    .from('loan_applications')
    .select('id, status')
    .eq('id', id)
    .maybeSingle()

  if (fetchErr) throw new Error(fetchErr.message)
  if (!existing) return null

  const previousStatus = String((existing as Record<string, unknown>).status) as LoanApplicationStatus

  const { data: updated, error: updateErr } = await supabase
    .from('loan_applications')
    .update({
      status: input.status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(
      'id, user_id, product_id, name, phone, amount, property_price, tenure_years, offer_snapshot, status, consent_version, consent_at, created_at, updated_at',
    )
    .single()

  if (updateErr) throw new Error(updateErr.message)

  const { error: eventErr } = await supabase.from('loan_application_events').insert({
    application_id: id,
    status: input.status,
    note: input.note?.trim() || null,
  })
  if (eventErr) throw new Error(eventErr.message)

  const { data: eventsData } = await supabase
    .from('loan_application_events')
    .select('id, status, note, created_at')
    .eq('application_id', id)
    .order('created_at', { ascending: true })

  const events = ((eventsData ?? []) as Record<string, unknown>[]).map(mapEvent)
  return {
    previousStatus,
    application: mapApplication(updated as Record<string, unknown>, events),
  }
}
