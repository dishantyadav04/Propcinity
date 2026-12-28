'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Download,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'
import AdminMapPreview from '@/components/admin/AdminMapPreview'
import { LANDMARK_CATEGORIES, type LandmarkRecord } from '@/lib/landmark-schema'
import { NEARBY_CATEGORY_ICONS, NEARBY_CATEGORY_LABELS, type NearbyCategory } from '@/lib/nearby-icons'
import { parseCoordinatesInput } from '@/lib/landmarks'

interface FormState {
  name: string
  category: NearbyCategory
  city: string
  locality: string
  lat: string
  lng: string
  is_active: boolean
}

const EMPTY_FORM: FormState = {
  name: '',
  category: 'school',
  city: 'Pune',
  locality: '',
  lat: '',
  lng: '',
  is_active: true,
}

const SAMPLE_CSV = [
  'name,category,city,locality,lat,lng',
  'Phoenix Mall of the Millennium,mall,Pune,Wakad,18.5998,73.7574',
  'Rajiv Gandhi Infotech Park Phase 1,it_park,Pune,Hinjewadi,18.5913,73.7389',
  'Jupiter Hospital,hospital,Pune,Baner,18.5641,73.7867',
  'Wakad Chowk Metro Station,metro,Pune,Wakad,18.5987,73.7615',
].join('\n')

export default function LandmarkManager() {
  const [landmarks, setLandmarks] = useState<LandmarkRecord[]>([])
  const [cities, setCities] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [cityFilter, setCityFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [maxPerCategory, setMaxPerCategory] = useState<number>(4)
  const [dirtySinceRecalc, setDirtySinceRecalc] = useState(false)

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<LandmarkRecord | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [coordPaste, setCoordPaste] = useState('')
  const [saving, setSaving] = useState(false)

  // Bulk CSV modal
  const [csvOpen, setCsvOpen] = useState(false)
  const [csvText, setCsvText] = useState('')
  const [importing, setImporting] = useState(false)
  const [importErrors, setImportErrors] = useState<{ row: number; message: string }[]>([])

  // Recalculate state
  const [recalculating, setRecalculating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const fetchLandmarksAndCities = useCallback(async () => {
    const [lmRes, cityRes] = await Promise.all([
      adminFetch('/api/admin/landmarks'),
      fetch('/api/locations/cities').catch(() => null),
    ])
    if (!lmRes.ok) throw new Error('Failed to load landmarks')
    const lmJson = (await lmRes.json()) as { landmarks?: LandmarkRecord[] }

    let names: string[] | null = null
    if (cityRes && cityRes.ok) {
      const cityJson = (await cityRes.json()) as { cities?: { name: string }[] }
      names = (cityJson.cities ?? []).map((c) => c.name).filter(Boolean)
    }
    return { landmarks: lmJson.landmarks ?? [], cities: names }
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchLandmarksAndCities()
      setLandmarks(data.landmarks)
      if (data.cities) setCities(data.cities)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load landmarks')
    } finally {
      setLoading(false)
    }
  }, [fetchLandmarksAndCities])

  useEffect(() => {
    let alive = true
    fetchLandmarksAndCities()
      .then((data) => {
        if (!alive) return
        setLandmarks(data.landmarks)
        if (data.cities) setCities(data.cities)
      })
      .catch((err) => {
        if (!alive) return
        toast.error(err instanceof Error ? err.message : 'Failed to load landmarks')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [fetchLandmarksAndCities])

  const allCityOptions = useMemo(() => {
    const set = new Set<string>(cities)
    for (const lm of landmarks) {
      if (lm.city) set.add(lm.city)
    }
    if (set.size === 0) set.add('Pune')
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [cities, landmarks])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return landmarks.filter((lm) => {
      if (cityFilter !== 'all' && lm.city.toLowerCase() !== cityFilter.toLowerCase()) return false
      if (categoryFilter !== 'all' && lm.category !== categoryFilter) return false
      if (q) {
        const hay = `${lm.name} ${lm.locality ?? ''} ${lm.city} ${NEARBY_CATEGORY_LABELS[lm.category]}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [landmarks, cityFilter, categoryFilter, search])

  const openCreate = () => {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      city: cityFilter !== 'all' ? cityFilter : allCityOptions[0] || 'Pune',
      category: categoryFilter !== 'all' ? (categoryFilter as NearbyCategory) : 'school',
    })
    setCoordPaste('')
    setModalOpen(true)
  }

  const openEdit = (lm: LandmarkRecord) => {
    setEditing(lm)
    setForm({
      name: lm.name,
      category: lm.category,
      city: lm.city,
      locality: lm.locality ?? '',
      lat: String(lm.lat),
      lng: String(lm.lng),
      is_active: lm.is_active,
    })
    setCoordPaste('')
    setModalOpen(true)
  }

  const applyCoordPaste = (raw: string) => {
    setCoordPaste(raw)
    const parsed = parseCoordinatesInput(raw)
    if (parsed) {
      setForm((prev) => ({
        ...prev,
        lat: String(Number(parsed.lat.toFixed(6))),
        lng: String(Number(parsed.lng.toFixed(6))),
      }))
      toast.success('Coordinates extracted')
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const latNum = parseFloat(form.lat)
    const lngNum = parseFloat(form.lng)
    if (!form.name.trim() || !form.city.trim()) {
      toast.error('Name and city are required')
      return
    }
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      toast.error('Enter valid numeric latitude and longitude')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        city: form.city.trim(),
        locality: form.locality.trim() || null,
        lat: latNum,
        lng: lngNum,
        is_active: form.is_active,
      }

      const res = editing
        ? await adminFetch(`/api/admin/landmarks?id=${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await adminFetch('/api/admin/landmarks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Could not save landmark')
        return
      }

      const saved = data.landmark as LandmarkRecord
      setLandmarks((prev) =>
        editing ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev],
      )
      setModalOpen(false)
      setDirtySinceRecalc(true)
      toast.success(editing ? 'Landmark updated' : 'Landmark added')
    } catch {
      toast.error('Failed to save landmark')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (lm: LandmarkRecord) => {
    try {
      const res = await adminFetch(`/api/admin/landmarks?id=${encodeURIComponent(lm.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !lm.is_active }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Failed to update status')
        return
      }
      setLandmarks((prev) => prev.map((item) => (item.id === lm.id ? data.landmark : item)))
      setDirtySinceRecalc(true)
    } catch {
      toast.error('Failed to update status')
    }
  }

  const handleDelete = async (lm: LandmarkRecord) => {
    if (!window.confirm(`Delete landmark "${lm.name}"? Run Recalculate Projects afterward to remove it from existing projects.`)) {
      return
    }
    setDeletingId(lm.id)
    try {
      const res = await adminFetch(`/api/admin/landmarks?id=${encodeURIComponent(lm.id)}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Failed to delete landmark')
        return
      }
      setLandmarks((prev) => prev.filter((item) => item.id !== lm.id))
      setDirtySinceRecalc(true)
      toast.success(`Deleted ${lm.name}`)
    } catch {
      toast.error('Failed to delete landmark')
    } finally {
      setDeletingId(null)
    }
  }

  const handleRecalculateAll = async () => {
    setRecalculating(true)
    try {
      const res = await adminFetch('/api/admin/landmarks/recalculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preview: false,
          city: cityFilter !== 'all' ? cityFilter : undefined,
          maxPerCategory,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Recalculation failed')
        return
      }
      const s = data.summary
      setDirtySinceRecalc(false)
      toast.success(
        `Updated ${s.projectsUpdated} project${s.projectsUpdated === 1 ? '' : 's'} (${s.osrmMatches} OSRM road distances${s.haversineFallbacks ? `, ${s.haversineFallbacks} fallback` : ''})`,
      )
    } catch {
      toast.error('Recalculation failed')
    } finally {
      setRecalculating(false)
    }
  }

  const handleCsvImport = async () => {
    if (!csvText.trim()) return
    setImporting(true)
    setImportErrors([])
    try {
      const res = await adminFetch('/api/admin/landmarks/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: csvText }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (Array.isArray(data.rowErrors)) setImportErrors(data.rowErrors)
        toast.error(data.error || 'CSV import failed')
        return
      }
      if (Array.isArray(data.rowErrors) && data.rowErrors.length > 0) {
        setImportErrors(data.rowErrors)
      }
      toast.success(`Imported ${data.inserted} landmarks (${data.skipped} duplicates skipped)`)
      setDirtySinceRecalc(true)
      await loadData()
      if (!data.rowErrors?.length) {
        setCsvOpen(false)
        setCsvText('')
      }
    } catch {
      toast.error('CSV import failed')
    } finally {
      setImporting(false)
    }
  }

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'propcinity-landmarks-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result)
    }
    reader.readAsText(file)
  }

  const previewLat = parseFloat(form.lat)
  const previewLng = parseFloat(form.lng)
  const hasPreviewCoords = Number.isFinite(previewLat) && Number.isFinite(previewLng) && Math.abs(previewLat) <= 90 && Math.abs(previewLng) <= 180

  const activeCount = useMemo(() => landmarks.filter((l) => l.is_active).length, [landmarks])

  return (
    <div className="space-y-5">
      {/* Pending recalculation reminder */}
      {dirtySinceRecalc && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--primary-strong)]/30 bg-[var(--primary-light)] px-4 py-3">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Catalog updated. Run recalculation to refresh OSRM driving distances across existing projects (manual project entries stay untouched).
          </p>
          <button
            type="button"
            onClick={handleRecalculateAll}
            disabled={recalculating}
            className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-50"
          >
            {recalculating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Recalculate now
          </button>
        </div>
      )}

      {/* Top controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono font-semibold text-[var(--text-primary)]">
            {landmarks.length} total
          </span>
          <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono">
            {activeCount} active
          </span>
          <label className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1">
            <span>Closest per category:</span>
            <select
              aria-label="Closest landmarks per category"
              value={maxPerCategory}
              onChange={(e) => setMaxPerCategory(Number(e.target.value))}
              className="bg-transparent font-mono font-semibold text-[var(--text-primary)] focus:outline-none"
            >
              <option value={3}>3</option>
              <option value={4}>4</option>
              <option value={5}>5</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRecalculateAll}
            disabled={recalculating || activeCount === 0}
            className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:opacity-40"
          >
            {recalculating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {cityFilter !== 'all' ? `Recalculate ${cityFilter} projects` : 'Recalculate all projects'}
          </button>
          <button
            type="button"
            onClick={() => {
              setImportErrors([])
              setCsvOpen(true)
            }}
            className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add landmark
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="grid grid-cols-1 gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by landmark name or locality..."
            aria-label="Search landmarks"
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by city"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
        >
          <option value="all">All cities</option>
          {allCityOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
        >
          <option value="all">All categories</option>
          {LANDMARK_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{NEARBY_CATEGORY_LABELS[cat]}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading landmarks...
          </div>
        ) : filtered.length === 0 ? (
          <div className="space-y-3 px-6 py-14 text-center">
            <MapPin className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {landmarks.length === 0 ? 'No landmarks added yet' : 'No landmarks match your filters'}
            </p>
            <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
              Add key schools, hospitals, metros, IT parks, and malls once with their latitude and longitude. Every project in that city will automatically calculate road driving distances via OSRM.
            </p>
            {landmarks.length === 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add first landmark
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Landmark</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">City / Locality</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((lm) => {
                  const Icon = NEARBY_CATEGORY_ICONS[lm.category]
                  return (
                    <tr key={lm.id} className="hover:bg-[var(--surface-raised)]/50">
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{lm.name}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                          <Icon className="h-3.5 w-3.5" />
                          {NEARBY_CATEGORY_LABELS[lm.category]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                        <span className="font-medium text-[var(--text-primary)]">{lm.city}</span>
                        {lm.locality ? ` · ${lm.locality}` : ''}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">
                        {lm.lat.toFixed(5)}, {lm.lng.toFixed(5)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(lm)}
                          className={`inline-flex items-center gap-1 rounded-[var(--radius-xs)] border px-2 py-0.5 text-xs font-semibold transition-colors ${
                            lm.is_active
                              ? 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
                              : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-muted)]'
                          }`}
                        >
                          {lm.is_active ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(lm)}
                            aria-label={`Edit ${lm.name}`}
                            className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(lm)}
                            disabled={deletingId === lm.id}
                            aria-label={`Delete ${lm.name}`}
                            className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-light)] hover:text-[var(--danger)] disabled:opacity-40"
                          >
                            {deletingId === lm.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </button>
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h2 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                {editing ? 'Edit landmark' : 'Add landmark'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close dialog"
                className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="lm-name" className="text-xs font-semibold text-[var(--text-secondary)]">
                  Landmark name
                </label>
                <input
                  id="lm-name"
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Phoenix Mall of the Millennium"
                  className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="lm-category" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Category
                  </label>
                  <select
                    id="lm-category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as NearbyCategory })}
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
                  >
                    {LANDMARK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{NEARBY_CATEGORY_LABELS[cat]}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lm-city" className="text-xs font-semibold text-[var(--text-secondary)]">
                    City
                  </label>
                  <input
                    id="lm-city"
                    list="landmark-city-list"
                    required
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Pune"
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
                  />
                  <datalist id="landmark-city-list">
                    {allCityOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lm-locality" className="text-xs font-semibold text-[var(--text-secondary)]">
                  Locality (optional)
                </label>
                <input
                  id="lm-locality"
                  type="text"
                  value={form.locality}
                  onChange={(e) => setForm({ ...form, locality: e.target.value })}
                  placeholder="e.g. Wakad, Hinjewadi, Baner"
                  className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
                />
              </div>

              {/* Quick Google Maps URL / lat,lng paste helper */}
              <div className="space-y-1.5 rounded-[var(--radius-xs)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-3">
                <label htmlFor="lm-paste" className="text-xs font-semibold text-[var(--text-secondary)]">
                  Quick paste (Google Maps URL or &ldquo;lat, lng&rdquo;)
                </label>
                <input
                  id="lm-paste"
                  type="text"
                  value={coordPaste}
                  onChange={(e) => applyCoordPaste(e.target.value)}
                  placeholder="Paste e.g. 18.5998, 73.7574 or Google Maps link"
                  className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="lm-lat" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Latitude
                  </label>
                  <input
                    id="lm-lat"
                    required
                    type="text"
                    inputMode="decimal"
                    value={form.lat}
                    onChange={(e) => {
                      if (/^-?\d*\.?\d*$/.test(e.target.value)) {
                        setForm({ ...form, lat: e.target.value })
                      }
                    }}
                    placeholder="18.5998"
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="lm-lng" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Longitude
                  </label>
                  <input
                    id="lm-lng"
                    required
                    type="text"
                    inputMode="decimal"
                    value={form.lng}
                    onChange={(e) => {
                      if (/^-?\d*\.?\d*$/.test(e.target.value)) {
                        setForm({ ...form, lng: e.target.value })
                      }
                    }}
                    placeholder="73.7574"
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
                  />
                </div>
              </div>

              {hasPreviewCoords && (
                <AdminMapPreview lat={previewLat} lng={previewLng} />
              )}

              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 accent-[var(--primary-strong)]"
                />
                Include in automatic project nearby calculations
              </label>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-[var(--radius-xs)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {editing ? 'Save changes' : 'Add landmark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {csvOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCsvOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h2 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                Bulk import landmarks (CSV)
              </h2>
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                aria-label="Close import dialog"
                className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                <span>Required headers: <code className="font-mono">name,category,city,lat,lng</code> (optional: <code className="font-mono">locality</code>)</span>
                <button
                  type="button"
                  onClick={downloadSampleCsv}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download sample CSV
                </button>
              </div>

              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFilePick}
                className="block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-[var(--radius-xs)] file:border file:border-[var(--border-strong)] file:bg-[var(--background)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--text-primary)]"
              />

              <textarea
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={SAMPLE_CSV}
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
              />

              {importErrors.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-[var(--radius-xs)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-3 text-xs text-[var(--danger)]">
                  <p className="mb-1 font-semibold">Rows skipped due to validation errors:</p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {importErrors.map((err, i) => (
                      <li key={i}>Row {err.row}: {err.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  onClick={() => setCsvOpen(false)}
                  className="rounded-[var(--radius-xs)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleCsvImport}
                  disabled={importing || !csvText.trim()}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                >
                  {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  Import landmarks
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
