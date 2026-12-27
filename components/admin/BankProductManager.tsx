'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Landmark,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'
import { useConfirm } from '@/components/admin/ui/ConfirmDialog'
import { PRODUCT_TYPES, rateAgeDays } from '@/lib/loan-product-schema'
import { formatINR } from '@/lib/finance-calculations'
import type { BankWithProducts, LoanProductAdminRecord, ProductType } from '@/lib/bank-schema'

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  home_loan: 'Home Loan',
  balance_transfer: 'Balance Transfer',
  top_up: 'Top-Up Loan',
  construction: 'Construction Loan',
  lap: 'Loan Against Property (LAP)',
}

const STALE_AFTER_DAYS = 45

function todayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseAliases(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  )
}

function optionalFloat(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

function optionalInt(raw: string): number | null {
  const value = optionalFloat(raw)
  return value == null ? null : Math.round(value)
}

type BankFormState = {
  id: string | null
  name: string
  aliases: string
  logo_url: string
  is_active: boolean
}

const EMPTY_BANK_FORM: BankFormState = {
  id: null,
  name: '',
  aliases: '',
  logo_url: '',
  is_active: true,
}

type ProductFormState = {
  id: string | null
  bank_id: string
  bank_name: string
  product_type: ProductType
  excellent: string
  good: string
  fair: string
  poor: string
  self_employed_premium_pct: string
  woman_concession_pct: string
  processing_fee_pct: string
  processing_fee_min: string
  processing_fee_max: string
  max_ltv_pct: string
  max_tenure_years: string
  min_income_monthly: string
  rate_as_of: string
  source_url: string
  penal_charges: string
  kfs_url: string
  notes: string
  is_active: boolean
}

function createProductFormState(
  bank: BankWithProducts,
  productType: ProductType = 'home_loan',
  existing?: LoanProductAdminRecord,
): ProductFormState {
  const rates = existing?.rate_by_band ?? {}
  return {
    id: existing?.id ?? null,
    bank_id: bank.id,
    bank_name: bank.name,
    product_type: existing?.product_type ?? productType,
    excellent: rates.excellent != null ? String(rates.excellent) : '',
    good: rates.good != null ? String(rates.good) : '',
    fair: rates.fair != null ? String(rates.fair) : '',
    poor: rates.poor != null ? String(rates.poor) : '',
    self_employed_premium_pct: existing ? String(existing.self_employed_premium_pct) : '0',
    woman_concession_pct: existing ? String(existing.woman_concession_pct ?? 0) : '0',
    processing_fee_pct: existing ? String(existing.processing_fee_pct) : '0.5',
    processing_fee_min: existing?.processing_fee_min != null ? String(existing.processing_fee_min) : '',
    processing_fee_max: existing?.processing_fee_max != null ? String(existing.processing_fee_max) : '',
    max_ltv_pct: existing?.max_ltv_pct != null ? String(existing.max_ltv_pct) : '',
    max_tenure_years: existing?.max_tenure_years != null ? String(existing.max_tenure_years) : '',
    min_income_monthly: existing?.min_income_monthly != null ? String(existing.min_income_monthly) : '',
    rate_as_of: existing?.rate_as_of ?? todayIso(),
    source_url: existing?.source_url ?? '',
    penal_charges: existing?.penal_charges ?? '',
    kfs_url: existing?.kfs_url ?? '',
    notes: existing?.notes ?? '',
    is_active: existing ? existing.is_active : true,
  }
}

export default function BankProductManager() {
  const confirm = useConfirm()
  const [banks, setBanks] = useState<BankWithProducts[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [bankForm, setBankForm] = useState<BankFormState | null>(null)
  const [savingBank, setSavingBank] = useState(false)

  const [productForm, setProductForm] = useState<ProductFormState | null>(null)
  const [savingProduct, setSavingProduct] = useState(false)

  const fetchBanks = useCallback(async () => {
    const res = await adminFetch('/api/admin/banks')
    if (!res.ok) throw new Error('Failed to load banks')
    const data = (await res.json()) as { banks?: BankWithProducts[] }
    return data.banks ?? []
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setBanks(await fetchBanks())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load banks')
    } finally {
      setLoading(false)
    }
  }, [fetchBanks])

  useEffect(() => {
    let alive = true
    fetchBanks()
      .then((list) => {
        if (alive) setBanks(list)
      })
      .catch((err) => {
        if (alive) toast.error(err instanceof Error ? err.message : 'Failed to load banks')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [fetchBanks])

  const filteredBanks = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return banks
    return banks.filter(
      (b) =>
        b.name.toLowerCase().includes(term) ||
        b.aliases.some((a) => a.toLowerCase().includes(term)),
    )
  }, [banks, search])

  const openCreateBank = () => {
    setProductForm(null)
    setBankForm({ ...EMPTY_BANK_FORM })
  }

  const openEditBank = (bank: BankWithProducts) => {
    setProductForm(null)
    setBankForm({
      id: bank.id,
      name: bank.name,
      aliases: bank.aliases.join(', '),
      logo_url: bank.logo_url ?? '',
      is_active: bank.is_active,
    })
  }

  const openProductEditor = (bank: BankWithProducts, productType: ProductType = 'home_loan') => {
    setBankForm(null)
    const existing = bank.loan_products.find((p) => p.product_type === productType)
    setProductForm(createProductFormState(bank, productType, existing))
  }

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bankForm) return
    const name = bankForm.name.trim()
    if (!name) {
      toast.error('Bank name is required')
      return
    }
    setSavingBank(true)
    try {
      const payload = {
        name,
        aliases: parseAliases(bankForm.aliases),
        logo_url: bankForm.logo_url.trim() || null,
        is_active: bankForm.is_active,
      }
      const res = await adminFetch(
        bankForm.id ? `/api/admin/banks?id=${bankForm.id}` : '/api/admin/banks',
        {
          method: bankForm.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to save bank')
      toast.success(bankForm.id ? 'Bank updated' : 'Bank created')
      setBankForm(null)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save bank')
    } finally {
      setSavingBank(false)
    }
  }

  const handleToggleBankActive = async (bank: BankWithProducts) => {
    setBusyId(bank.id)
    try {
      const res = await adminFetch(`/api/admin/banks?id=${bank.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !bank.is_active }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to update bank')
      toast.success(bank.is_active ? 'Bank hidden from public rates' : 'Bank activated')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update bank')
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteBank = async (bank: BankWithProducts) => {
    const ok = await confirm({
      title: `Delete bank "${bank.name}"?`,
      description: 'This removes the bank and all of its loan products. This cannot be undone.',
      confirmLabel: 'Delete bank',
      tone: 'danger',
    })
    if (!ok) return
    setBusyId(bank.id)
    try {
      const res = await adminFetch(`/api/admin/banks?id=${bank.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to delete bank')
      toast.success('Bank deleted')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete bank')
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productForm) return

    const rate_by_band: Record<string, number> = {}
    const ex = optionalFloat(productForm.excellent)
    const gd = optionalFloat(productForm.good)
    const fr = optionalFloat(productForm.fair)
    const pr = optionalFloat(productForm.poor)
    if (ex != null) rate_by_band.excellent = ex
    if (gd != null) rate_by_band.good = gd
    if (fr != null) rate_by_band.fair = fr
    if (pr != null) rate_by_band.poor = pr

    if (Object.keys(rate_by_band).length === 0) {
      toast.error('Enter at least one credit-band interest rate')
      return
    }
    if (!productForm.rate_as_of.trim()) {
      toast.error('Rate as-of date is required')
      return
    }

    const payload = {
      bank_id: productForm.bank_id,
      product_type: productForm.product_type,
      rate_by_band,
      self_employed_premium_pct: optionalFloat(productForm.self_employed_premium_pct) ?? 0,
      woman_concession_pct: optionalFloat(productForm.woman_concession_pct) ?? 0,
      processing_fee_pct: optionalFloat(productForm.processing_fee_pct) ?? 0,
      processing_fee_min: optionalInt(productForm.processing_fee_min),
      processing_fee_max: optionalInt(productForm.processing_fee_max),
      max_ltv_pct: optionalFloat(productForm.max_ltv_pct),
      max_tenure_years: optionalInt(productForm.max_tenure_years),
      min_income_monthly: optionalInt(productForm.min_income_monthly),
      rate_as_of: productForm.rate_as_of.trim(),
      source_url: productForm.source_url.trim() || null,
      penal_charges: productForm.penal_charges.trim() || null,
      kfs_url: productForm.kfs_url.trim() || null,
      notes: productForm.notes.trim() || null,
      is_active: productForm.is_active,
    }

    setSavingProduct(true)
    try {
      const res = await adminFetch(
        productForm.id ? `/api/admin/loan-products?id=${productForm.id}` : '/api/admin/loan-products',
        {
          method: productForm.id ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to save loan product')
      toast.success(productForm.id ? 'Loan rates updated' : 'Loan product saved')
      setProductForm(null)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save loan product')
    } finally {
      setSavingProduct(false)
    }
  }

  const handleDeleteProduct = async (product: LoanProductAdminRecord, bankName: string) => {
    const ok = await confirm({
      title: `Remove home-loan rates for "${bankName}"?`,
      description: 'The bank record stays, but its home-loan product will no longer appear in finance estimates.',
      confirmLabel: 'Delete product',
      tone: 'danger',
    })
    if (!ok) return
    setBusyId(product.id)
    try {
      const res = await adminFetch(`/api/admin/loan-products?id=${product.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Failed to delete product')
      toast.success('Loan product deleted')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete product')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search banks or aliases..."
            aria-label="Search banks or aliases"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          />
        </div>
        <button
          type="button"
          onClick={openCreateBank}
          className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add bank
        </button>
      </div>

      {/* Link to project approvals hint */}
      <div className="flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] p-4 text-xs text-[var(--text-secondary)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-bold text-[var(--text-primary)]">Link to project approvals</p>
          <p>
            Project bank approvals stay stored as <code className="rounded bg-[var(--surface)] px-1 py-0.5 font-mono">{'{ bankName, logoUrl }'}</code> on each project.
            The finance engine matches them automatically by bank name or aliases. Add common short names in the aliases field below so approvals link cleanly.
            Rates older than {STALE_AFTER_DAYS} days are flagged as stale.
          </p>
        </div>
      </div>

      {/* Create / Edit Bank Form */}
      {bankForm && (
        <form
          onSubmit={handleSaveBank}
          className="space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {bankForm.id ? 'Edit bank' : 'Add bank'}
            </h2>
            <button
              type="button"
              onClick={() => setBankForm(null)}
              aria-label="Close bank form"
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-raised)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Bank name *</span>
              <input
                required
                value={bankForm.name}
                onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })}
                placeholder="e.g. State Bank of India"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Aliases (comma-separated)</span>
              <input
                value={bankForm.aliases}
                onChange={(e) => setBankForm({ ...bankForm, aliases: e.target.value })}
                placeholder="e.g. SBI, SBI Home Loans"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <span className="block text-[11px] text-[var(--text-muted)]">
                Other names projects use for this bank
              </span>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Logo URL (optional)</span>
              <input
                type="url"
                value={bankForm.logo_url}
                onChange={(e) => setBankForm({ ...bankForm, logo_url: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>

            <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={bankForm.is_active}
                onChange={(e) => setBankForm({ ...bankForm, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-[var(--border)]"
              />
              Active (visible in public finance estimates)
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBankForm(null)}
              className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingBank}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {savingBank ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Check className="h-3.5 w-3.5" />}
              {bankForm.id ? 'Save bank' : 'Create bank'}
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Home-Loan Product Form */}
      {productForm && (
        <form
          onSubmit={handleSaveProduct}
          className="space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {productForm.id ? 'Edit loan product' : 'Add loan product'}: {productForm.bank_name} ({PRODUCT_TYPE_LABELS[productForm.product_type]})
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Enter verified bank rates only and record the date they were checked.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProductForm(null)}
              aria-label="Close product form"
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-raised)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Product type *</span>
              <select
                value={productForm.product_type}
                onChange={(e) => {
                  const nextType = e.target.value as ProductType
                  const bank = banks.find((b) => b.id === productForm.bank_id)
                  if (bank) {
                    const existing = bank.loan_products.find((p) => p.product_type === nextType)
                    setProductForm(createProductFormState(bank, nextType, existing))
                  } else {
                    setProductForm({ ...productForm, product_type: nextType })
                  }
                }}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {PRODUCT_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {PRODUCT_TYPE_LABELS[pt]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Woman co-applicant discount (%)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                max={2}
                value={productForm.woman_concession_pct}
                onChange={(e) => setProductForm({ ...productForm, woman_concession_pct: e.target.value })}
                placeholder="e.g. 0.05"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-bold text-[var(--text-primary)]">
              Annual interest rate (%) by CIBIL band (enter at least one)
            </legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                ['excellent', 'Excellent (750+)'],
                ['good', 'Good (700-749)'],
                ['fair', 'Fair (650-699)'],
                ['poor', 'Poor (<650)'],
              ] as const).map(([key, label]) => (
                <label key={key} className="space-y-1 text-xs">
                  <span className="text-[var(--text-secondary)]">{label}</span>
                  <input
                    type="number"
                    step="0.05"
                    min={3}
                    max={25}
                    value={productForm[key]}
                    onChange={(e) => setProductForm({ ...productForm, [key]: e.target.value })}
                    placeholder="e.g. 8.50"
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Self-employed premium (%)</span>
              <input
                type="number"
                step="0.05"
                min={0}
                max={3}
                value={productForm.self_employed_premium_pct}
                onChange={(e) => setProductForm({ ...productForm, self_employed_premium_pct: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Processing fee (%) *</span>
              <input
                required
                type="number"
                step="0.05"
                min={0}
                max={3}
                value={productForm.processing_fee_pct}
                onChange={(e) => setProductForm({ ...productForm, processing_fee_pct: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Rate as of (YYYY-MM-DD) *</span>
              <input
                required
                type="date"
                value={productForm.rate_as_of}
                onChange={(e) => setProductForm({ ...productForm, rate_as_of: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Fee min (INR, ex-GST)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={productForm.processing_fee_min}
                onChange={(e) => setProductForm({ ...productForm, processing_fee_min: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Fee max (INR, ex-GST)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={productForm.processing_fee_max}
                onChange={(e) => setProductForm({ ...productForm, processing_fee_max: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Max LTV (%)</span>
              <input
                type="number"
                min={10}
                max={95}
                step="0.5"
                value={productForm.max_ltv_pct}
                onChange={(e) => setProductForm({ ...productForm, max_ltv_pct: e.target.value })}
                placeholder="Optional (RBI tier)"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Max tenure (years)</span>
              <input
                type="number"
                min={1}
                max={40}
                step={1}
                value={productForm.max_tenure_years}
                onChange={(e) => setProductForm({ ...productForm, max_tenure_years: e.target.value })}
                placeholder="e.g. 30"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Min monthly income (INR)</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={productForm.min_income_monthly}
                onChange={(e) => setProductForm({ ...productForm, min_income_monthly: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Source URL</span>
              <input
                type="url"
                value={productForm.source_url}
                onChange={(e) => setProductForm({ ...productForm, source_url: e.target.value })}
                placeholder="https://bank.example/home-loan-rates"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Key Fact Statement (KFS) URL</span>
              <input
                type="url"
                value={productForm.kfs_url}
                onChange={(e) => setProductForm({ ...productForm, kfs_url: e.target.value })}
                placeholder="https://bank.example/home-loan-kfs.pdf"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-bold text-[var(--text-primary)]">Penal charges (as published by lender)</span>
              <input
                type="text"
                maxLength={300}
                value={productForm.penal_charges}
                onChange={(e) => setProductForm({ ...productForm, penal_charges: e.target.value })}
                placeholder="e.g. 2% p.a. on overdue EMI amount (excl. compounding)"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-bold text-[var(--text-primary)]">Notes (internal)</span>
            <textarea
              rows={2}
              maxLength={500}
              value={productForm.notes}
              onChange={(e) => setProductForm({ ...productForm, notes: e.target.value })}
              placeholder="Optional notes on rate sheet or special conditions"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-sm"
            />
          </label>

          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={productForm.is_active}
              onChange={(e) => setProductForm({ ...productForm, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-[var(--border)]"
            />
            Active (included in public loan offers)
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setProductForm(null)}
              className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProduct}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {savingProduct ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Check className="h-3.5 w-3.5" />}
              Save rates
            </button>
          </div>
        </form>
      )}

      {/* Banks & Home-Loan Products table */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-[var(--text-muted)]">
          <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" />
        </div>
      ) : filteredBanks.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <Landmark className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
            {banks.length === 0 ? 'No banks added yet' : 'No banks match your search'}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Add banks and enter verified home-loan rates with their checked date so buyers can compare offers.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Bank</th>
                <th className="px-4 py-3">Home-loan rates (%)</th>
                <th className="px-4 py-3">Fees &amp; caps</th>
                <th className="px-4 py-3">Rate as of</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredBanks.map((bank) => {
                const product = bank.loan_products.find((p) => p.product_type === 'home_loan')
                const ageDays = product ? rateAgeDays(product.rate_as_of) : null
                const isStale = ageDays != null && ageDays > STALE_AFTER_DAYS
                const busy = busyId === bank.id || (product != null && busyId === product.id)

                return (
                  <tr
                    key={bank.id}
                    className={bank.is_active ? 'align-top' : 'align-top opacity-60'}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{bank.name}</span>
                        {!bank.is_active && (
                          <span className="rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                            Inactive
                          </span>
                        )}
                      </div>
                      {bank.aliases.length > 0 && (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          Aliases: {bank.aliases.join(', ')}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {product ? (
                        <div className="space-y-1 text-xs">
                          <div className="flex flex-wrap gap-1.5">
                            {(['excellent', 'good', 'fair', 'poor'] as const).map((band) => {
                              const value = product.rate_by_band[band]
                              if (value == null) return null
                              return (
                                <span
                                  key={band}
                                  className="rounded-md border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-semibold text-[var(--text-primary)]"
                                >
                                  {band}: {value}%
                                </span>
                              )
                            })}
                          </div>
                          {product.self_employed_premium_pct > 0 && (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Self-employed: +{product.self_employed_premium_pct}%
                            </p>
                          )}
                          {!product.is_active && (
                            <p className="text-[11px] font-bold text-amber-700">Product hidden</p>
                          )}
                            {product && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {bank.loan_products.map((lp) => (
                                  <button
                                    key={lp.id}
                                    type="button"
                                    onClick={() => openProductEditor(bank, lp.product_type)}
                                    className="rounded border border-[var(--border)] bg-[var(--background)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                                  >
                                    {PRODUCT_TYPE_LABELS[lp.product_type]}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic text-[var(--text-muted)]">No loan products yet</span>
                        )}
                    </td>

                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      {product ? (
                        <div className="space-y-0.5">
                          <p>
                            Fee: {product.processing_fee_pct}%
                            {product.processing_fee_min != null || product.processing_fee_max != null
                              ? ` (${product.processing_fee_min != null ? formatINR(product.processing_fee_min) : '0'} - ${
                                  product.processing_fee_max != null ? formatINR(product.processing_fee_max) : 'no cap'
                                })`
                              : ''}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {[
                              product.max_ltv_pct != null ? `LTV ${product.max_ltv_pct}%` : null,
                              product.max_tenure_years != null ? `Max ${product.max_tenure_years}y` : null,
                              product.min_income_monthly != null
                                ? `Min ${formatINR(product.min_income_monthly)}/mo`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' | ') || 'Standard limits'}
                          </p>
                          {product.penal_charges && (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Penal: {product.penal_charges}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">-</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-xs">
                      {product ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {product.rate_as_of}
                            </span>
                            {isStale && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700"
                                title={`Last updated ${ageDays} days ago`}
                              >
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                Stale
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {product.source_url && (
                              <a
                                href={product.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline"
                              >
                                Source
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                            {product.kfs_url && (
                              <a
                                href={product.kfs_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline"
                              >
                                KFS
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--text-muted)]">-</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-[var(--text-muted)]" />
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openProductEditor(bank, 'home_loan')}
                              className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                            >
                              {bank.loan_products.length > 0 ? 'Manage products' : 'Add product'}
                            </button>
                            {product && (
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(product, bank.name)}
                                title="Delete loan product"
                                aria-label={`Delete loan product for ${bank.name}`}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditBank(bank)}
                              title="Edit bank"
                              aria-label={`Edit ${bank.name}`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary)]"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBankActive(bank)}
                              title={bank.is_active ? 'Deactivate bank' : 'Activate bank'}
                              aria-label={bank.is_active ? `Deactivate ${bank.name}` : `Activate ${bank.name}`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                            >
                              {bank.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBank(bank)}
                              title="Delete bank"
                              aria-label={`Delete ${bank.name}`}
                              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
