import { storage, STORAGE_KEYS } from '@/lib/storage'
import type { CreditBand, EmploymentType, FinanceProfile } from '@/lib/finance-engine'

export const FINANCE_EVENT = 'financeProfileUpdated'

export interface StoredFinance extends FinanceProfile {
  ratePct: number
  tenureYears: number
  v: 2
}

export const DEFAULT_FINANCE: StoredFinance = {
  v: 2, monthlyIncome: 0, coApplicantIncome: 0, existingEmis: 0, age: 0, employment: 'salaried',
  savings: 0, creditBand: 'unknown', monthlyRent: 0, ratePct: 8.5, tenureYears: 20,
}

const EMPLOYMENT: EmploymentType[] = ['salaried', 'self_employed']
const BANDS: CreditBand[] = ['excellent', 'good', 'fair', 'poor', 'unknown']

const num = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'string' ? Number(v.replace(/[^\d.]/g, '')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

/**
 * Accepts anything read from storage. Understands the legacy shape written by CostOfOwnershipPanel
 * ({ income, existing, ratePct, tenure } with string values) and the v2 shape.
 */
export function normalizeFinance(raw: unknown): StoredFinance {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_FINANCE
  return {
    v: 2,
    monthlyIncome: num(r.monthlyIncome ?? r.income, 0, 100_000_000, d.monthlyIncome),
    coApplicantIncome: num(r.coApplicantIncome, 0, 100_000_000, 0),
    existingEmis: num(r.existingEmis ?? r.existing, 0, 100_000_000, d.existingEmis),
    age: num(r.age, 0, 100, d.age),
    employment: EMPLOYMENT.includes(r.employment as EmploymentType) ? (r.employment as EmploymentType) : d.employment,
    savings: num(r.savings, 0, 10_000_000_000, d.savings),
    creditBand: BANDS.includes(r.creditBand as CreditBand) ? (r.creditBand as CreditBand) : d.creditBand,
    monthlyRent: num(r.monthlyRent, 0, 100_000_000, 0),
    ratePct: num(r.ratePct, 3, 25, d.ratePct),
    tenureYears: num(r.tenureYears ?? r.tenure, 1, 30, d.tenureYears),
  }
}

/** The engine needs income and a plausible age before it can say anything useful. */
export function isFinanceReady(f: StoredFinance): boolean {
  return f.monthlyIncome > 0 && f.age >= 21 && f.age <= 70
}

export function readFinance(): StoredFinance {
  return normalizeFinance(storage.get<unknown>(STORAGE_KEYS.FINANCE, null))
}

export function writeFinance(patch: Partial<StoredFinance>): StoredFinance {
  const next = normalizeFinance({ ...readFinance(), ...patch })
  storage.set(STORAGE_KEYS.FINANCE, next)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FINANCE_EVENT))
  return next
}
