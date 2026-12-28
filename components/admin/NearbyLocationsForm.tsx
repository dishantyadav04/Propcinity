'use client';

import { useState } from "react";
import Link from "next/link";
import { Plus, X, Pencil, RefreshCw, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { ManualNearbyLocation } from "@/types/project";
import { NEARBY_CATEGORY_ICONS, NEARBY_CATEGORY_LABELS, type NearbyCategory } from "@/lib/nearby-icons";
import { adminFetch } from "@/lib/admin-fetch";

const CATEGORIES: { value: NearbyCategory; label: string }[] = (
  ['school', 'hospital', 'mall', 'supermarket', 'metro', 'it_park', 'park', 'restaurant', 'bank', 'pharmacy', 'other'] as const
).map(value => ({ value, label: NEARBY_CATEGORY_LABELS[value] }));

interface NearbyLocationsFormProps {
  value: ManualNearbyLocation[];
  onChange: (locs: ManualNearbyLocation[]) => void;
  lat?: number;
  lng?: number;
  city?: string;
  errors?: Record<string, string[]>;
}

export default function NearbyLocationsForm({
  value,
  onChange,
  lat,
  lng,
  city,
  errors,
}: NearbyLocationsFormProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ManualNearbyLocation['category']>('school');
  const [distance, setDistance] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ManualNearbyLocation['category']>('school');
  const [editDistance, setEditDistance] = useState('');

  const [maxPerCategory, setMaxPerCategory] = useState<number>(4);
  const [calculating, setCalculating] = useState(false);

  const hasValidCoords =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0);

  const startEdit = (loc: ManualNearbyLocation) => {
    setEditingId(loc.id);
    setEditName(loc.name);
    setEditCategory(loc.category);
    setEditDistance(loc.distance);
  };

  const saveEdit = (id: string) => {
    if (!editName.trim() || !editDistance.trim()) return;
    onChange(value.map(l => l.id === id
      ? {
          ...l,
          name: editName.trim(),
          category: editCategory,
          distance: editDistance.trim(),
          // Mark as manual override so future auto-recalculations preserve this edit.
          source: 'manual',
          distanceMethod: 'manual',
          durationMinutes: undefined,
        }
      : l
    ));
    setEditingId(null);
  };

  const add = () => {
    if (!name.trim() || !distance.trim()) return;
    onChange([...value, {
      id: crypto.randomUUID(),
      name: name.trim(),
      category,
      distance: distance.trim(),
      source: 'manual',
      distanceMethod: 'manual',
    }]);
    setName(''); setDistance('');
  };

  const remove = (id: string) => onChange(value.filter(l => l.id !== id));

  const autoCalculate = async () => {
    if (!hasValidCoords) {
      toast.error('Enter valid project latitude and longitude first.');
      return;
    }
    setCalculating(true);
    try {
      const res = await adminFetch('/api/admin/landmarks/recalculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preview: true,
          lat,
          lng,
          city: city || undefined,
          maxPerCategory,
          existing: value,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not calculate nearby landmarks');
        return;
      }
      const next = (data.nearbyLocations ?? []) as ManualNearbyLocation[];
      const stats = data.stats as {
        catalogCount: number;
        osrmCount: number;
        haversineCount: number;
        manualCount: number;
      } | undefined;
      onChange(next);
      if (stats && stats.catalogCount === 0) {
        toast.info('No active landmarks found within range for this city. Add them in Admin > Landmarks.');
      } else if (stats) {
        toast.success(
          `Calculated ${stats.catalogCount} nearby landmarks (${stats.osrmCount} via OSRM road distance${stats.haversineCount ? `, ${stats.haversineCount} fallback` : ''})${stats.manualCount ? ` · kept ${stats.manualCount} manual` : ''}`
        );
      }
    } catch {
      toast.error('Failed to calculate nearby landmarks');
    } finally {
      setCalculating(false);
    }
  };

  const catalogCount = value.filter(v => v.source === 'catalog').length;
  const manualCount = value.length - catalogCount;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Nearby locations
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Auto-calculated via OSRM road distance from your master Landmarks catalog (saved once per project). Manual edits and custom places are preserved.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
            <span>Top</span>
            <select
              aria-label="Closest landmarks per category"
              value={maxPerCategory}
              onChange={e => setMaxPerCategory(Number(e.target.value))}
              className="bg-transparent font-mono font-semibold text-[var(--text-primary)] focus:outline-none"
            >
              <option value={3}>3</option>
              <option value={4}>4</option>
              <option value={5}>5</option>
            </select>
            <span>/ cat</span>
          </label>
          <button
            type="button"
            onClick={autoCalculate}
            disabled={calculating || !hasValidCoords}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-hover)] disabled:opacity-40"
          >
            {calculating ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            Auto-calculate (OSRM)
          </button>
          <Link
            href="/admin/landmarks"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            Catalog
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <span>{catalogCount} auto-calculated</span>
          <span>·</span>
          <span>{manualCount} manual</span>
        </div>
      )}

      {/* Existing entries */}
      <div className="space-y-2">
        {value.map((loc, idx) => {
          const CatIcon = NEARBY_CATEGORY_ICONS[loc.category];
          const isEditing = editingId === loc.id;
          const isCatalog = loc.source === 'catalog';

          const nameError = errors?.[`nearby_locations.${idx}.name`]
          const categoryError = errors?.[`nearby_locations.${idx}.category`]
          const distanceError = errors?.[`nearby_locations.${idx}.distance`]

          if (isEditing) {
            return (
              <div key={loc.id} className="space-y-2">
                <div className="flex flex-wrap gap-2 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/30 bg-[var(--primary-light)]/50 p-2.5">
                  <input
                    type="text"
                    aria-label="Edit landmark name"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    className="min-w-[120px] flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                  <select
                    aria-label="Edit landmark category"
                    value={editCategory}
                    onChange={e => setEditCategory(e.target.value as ManualNearbyLocation['category'])}
                    className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  >
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <input
                    type="text"
                    aria-label="Edit landmark distance"
                    value={editDistance}
                    onChange={e => setEditDistance(e.target.value)}
                    placeholder="e.g. 700 m"
                    className="w-24 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                  <div className="flex gap-1">
                    <button type="button" onClick={() => saveEdit(loc.id)}
                      className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#AD2E00]">
                      Save
                    </button>
                    <button type="button" onClick={() => setEditingId(null)}
                      className="rounded-[var(--radius-xs)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      Cancel
                    </button>
                  </div>
                </div>
                {nameError && <p data-field-error={`nearby_locations.${idx}.name`} className="text-xs font-semibold text-[var(--danger)]">{nameError.join(', ')}</p>}
                {categoryError && <p data-field-error={`nearby_locations.${idx}.category`} className="text-xs font-semibold text-[var(--danger)]">{categoryError.join(', ')}</p>}
                {distanceError && <p data-field-error={`nearby_locations.${idx}.distance`} className="text-xs font-semibold text-[var(--danger)]">{distanceError.join(', ')}</p>}
              </div>
            );
          }

          return (
            <div key={loc.id} className="space-y-1">
              <div
                className="group flex items-center justify-between rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-2.5">
                <button
                  type="button"
                  className="flex flex-1 flex-wrap items-center gap-2 text-left hover:opacity-80"
                  onClick={() => startEdit(loc)}
                >
                  <span className="text-base text-[var(--text-muted)]"><CatIcon className="h-4 w-4" aria-hidden="true" /></span>
                  <span className="text-sm font-medium text-[var(--text-primary)]">{loc.name}</span>
                  <span className="text-xs text-[var(--text-muted)]">·</span>
                  <span className="font-mono text-xs font-semibold text-[var(--primary-strong)]">
                    {loc.distance}
                    {typeof loc.durationMinutes === 'number' ? ` (~${loc.durationMinutes} min)` : ''}
                  </span>
                  <span
                    className={`rounded-[var(--radius-xs)] border px-1.5 py-0.5 text-[10px] font-semibold ${
                      isCatalog
                        ? 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)]'
                        : 'border-[var(--primary-strong)]/25 bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    }`}
                  >
                    {isCatalog ? (loc.distanceMethod === 'osrm' ? 'Auto · OSRM' : 'Auto · Est.') : 'Manual'}
                  </span>
                  <Pencil className="ml-1 h-3 w-3 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${loc.name}`}
                  onClick={() => remove(loc.id)}
                  className="ml-2 p-1 text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--danger)]">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {nameError && <p data-field-error={`nearby_locations.${idx}.name`} className="text-xs font-semibold text-[var(--danger)]">{nameError.join(', ')}</p>}
              {categoryError && <p data-field-error={`nearby_locations.${idx}.category`} className="text-xs font-semibold text-[var(--danger)]">{categoryError.join(', ')}</p>}
              {distanceError && <p data-field-error={`nearby_locations.${idx}.distance`} className="text-xs font-semibold text-[var(--danger)]">{distanceError.join(', ')}</p>}
            </div>
          );
        })}
      </div>

      {/* Add custom manual entry */}
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="text-xs font-semibold text-[var(--text-secondary)]">
          Add custom project-specific place (optional)
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            aria-label="New landmark name"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())}
            placeholder="Name, e.g. Proposed 24m DP Road"
            className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none sm:col-span-2"
          />
          <select
            aria-label="New landmark category"
            value={category}
            onChange={e => setCategory(e.target.value as ManualNearbyLocation['category'])}
            className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          >
            {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="New landmark distance"
              value={distance}
              onChange={e => setDistance(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())}
              placeholder="e.g. 700 m"
              className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
            <button
              type="button"
              aria-label="Add nearby location"
              onClick={add}
              disabled={!name.trim() || !distance.trim()}
              className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-2 text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
