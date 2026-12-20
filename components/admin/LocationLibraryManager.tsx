'use client';

import { useState, useEffect } from 'react';
import { Plus, X, ChevronDown, ChevronRight, Loader2, Edit2, Check, EyeOff, Eye, Trash2 } from 'lucide-react';
import { City, Locality } from '@/types/location';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/admin-fetch';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';

// ─── City row ─────────────────────────────────────────────────────────────────

function CityRow({
  city,
  isExpanded,
  onToggle,
  onRenamed,
  onDeactivated,
  onDeleted,
}: {
  city: City;
  isExpanded: boolean;
  onToggle: () => void;
  onRenamed: (id: string, name: string) => void;
  onDeactivated: (id: string, active: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(city.name);
  const [busy, setBusy] = useState(false);

  const saveRename = async () => {
    if (!editName.trim() || editName.trim() === city.name) {
      setEditing(false);
      setEditName(city.name);
      return;
    }
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/cities?id=${city.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim() }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      onRenamed(city.id, editName.trim());
      toast.success('City renamed');
    } catch (e: any) {
      toast.error(e.message);
      setEditName(city.name);
    } finally {
      setBusy(false);
      setEditing(false);
    }
  };

  const toggleActive = async () => {
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/cities?id=${city.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !city.is_active }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      onDeactivated(city.id, !city.is_active);
      toast.success(city.is_active ? 'City deactivated' : 'City activated');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteCity = async () => {
    const ok = await confirm({
      title: `Delete city "${city.name}"?`,
      description: 'This removes the city and all of its localities. This cannot be undone.',
      confirmLabel: 'Delete city',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/cities?id=${city.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      onDeleted(city.id);
      toast.success('City deleted');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-[var(--radius-sm)] border transition-colors duration-150 ${
        city.is_active ? 'border-[var(--border)]' : 'border-dashed border-[var(--border)] opacity-60'
      }`}
    >
      <div className="group flex items-center gap-3 bg-[var(--surface-raised)] px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={isExpanded ? `Collapse ${city.name}` : `Expand ${city.name}`}
          className="text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
        >
          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        {editing ? (
          <input
            autoFocus
            aria-label="City name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveRename();
              if (e.key === 'Escape') { setEditing(false); setEditName(city.name); }
            }}
            className="flex-1 rounded-[var(--radius-xs)] border border-[var(--primary-strong)] bg-[var(--surface)] px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
          />
        ) : (
          <span className="flex-1 text-sm font-semibold text-[var(--text-primary)]">
            {city.name}
            {city.state && (
              <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">{city.state}</span>
            )}
          </span>
        )}

        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-[var(--text-muted)]" />
          ) : editing ? (
            <button
              type="button"
              onClick={saveRename}
              className="p-1.5 text-[var(--success)] hover:bg-[var(--success)]/10 rounded-lg transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 rounded-lg transition-colors"
                title="Rename city"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleActive}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--warning)] hover:bg-[var(--warning)]/10 rounded-lg transition-colors"
                title={city.is_active ? 'Deactivate city' : 'Activate city'}
              >
                {city.is_active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={deleteCity}
                className="p-1.5 text-[var(--text-muted)] hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete city"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {isExpanded && <LocalityList cityId={city.id} />}
    </div>
  );
}

// ─── Locality list (per-city) ─────────────────────────────────────────────────

function LocalityList({ cityId }: { cityId: string }) {
  const confirm = useConfirm();
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setLoading(true);
    adminFetch(`/api/admin/localities?city_id=${cityId}`)
      .then((r) => r.json())
      .then((d) => setLocalities(d.localities || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [cityId]);

  const addLocality = async () => {
    if (!newName.trim()) return;
    setAdding(true);
    try {
      const res = await adminFetch('/api/admin/localities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city_id: cityId, name: newName.trim() }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      const { locality } = await res.json();
      setLocalities((prev) => [...prev, locality].sort((a, b) => a.name.localeCompare(b.name)));
      setNewName('');
      toast.success('Locality added');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAdding(false);
    }
  };

  const toggleLocality = async (loc: Locality) => {
    try {
      const res = await adminFetch(`/api/admin/localities?id=${loc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !loc.is_active }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setLocalities((prev) =>
        prev.map((l) => (l.id === loc.id ? { ...l, is_active: !l.is_active } : l))
      );
      toast.success(loc.is_active ? 'Locality deactivated' : 'Locality activated');
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const deleteLocality = async (loc: Locality) => {
    const ok = await confirm({
      title: `Delete locality "${loc.name}"?`,
      description: 'Projects using this locality keep their current location text.',
      confirmLabel: 'Delete locality',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await adminFetch(`/api/admin/localities?id=${loc.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setLocalities((prev) => prev.filter((l) => l.id !== loc.id));
      toast.success('Locality deleted');
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-3 border-t border-[var(--border)] bg-[var(--surface)] p-4">
      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> Loading localities...
        </div>
      ) : localities.length === 0 ? (
        <p className="text-xs italic text-[var(--text-muted)]">No localities yet. Add one below.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {localities.map((loc) => (
            <span
              key={loc.id}
              className={`flex items-center gap-1.5 rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                loc.is_active
                  ? 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                  : 'border-dashed border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-muted)] line-through'
              }`}
            >
              {loc.name}
              <button
                type="button"
                onClick={() => toggleLocality(loc)}
                className="transition-colors duration-150 hover:text-[var(--warning)]"
                title={loc.is_active ? 'Deactivate' : 'Activate'}
                aria-label={loc.is_active ? `Deactivate ${loc.name}` : `Activate ${loc.name}`}
              >
                {loc.is_active ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => deleteLocality(loc)}
                className="transition-colors duration-150 hover:text-[var(--danger)]"
                title="Delete locality"
                aria-label={`Delete ${loc.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Add locality input */}
      <div className="flex items-center gap-2 pt-1">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLocality(); } }}
          placeholder="Add locality name..."
          aria-label="New locality name"
          className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={addLocality}
          disabled={!newName.trim() || adding}
          aria-label="Add locality"
          className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-2 text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-40"
        >
          {adding ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

// ─── Main LocationLibraryManager ─────────────────────────────────────────────

export default function LocationLibraryManager() {
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCity, setExpandedCity] = useState<string | null>(null);
  const [newCityName, setNewCityName] = useState('');
  const [newCityState, setNewCityState] = useState('');
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    adminFetch('/api/admin/cities')
      .then((r) => r.json())
      .then((d) => setCities(d.cities || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const addCity = async () => {
    if (!newCityName.trim()) return;
    setAdding(true);
    try {
      const res = await adminFetch('/api/admin/cities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCityName.trim(), state: newCityState.trim() }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      const { city } = await res.json();
      setCities((prev) => [...prev, city].sort((a, b) => a.name.localeCompare(b.name)));
      setNewCityName('');
      setNewCityState('');
      setExpandedCity(city.id);
      toast.success('City added');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setAdding(false);
    }
  };

  const displayedCities = showAll ? cities : cities.filter((c) => c.is_active);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--text-muted)]">
          {cities.length} {cities.length === 1 ? 'city' : 'cities'} total
          {!showAll && cities.some((c) => !c.is_active) && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="ml-2 text-[var(--primary)] hover:underline"
            >
              (show inactive)
            </button>
          )}
          {showAll && (
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className="ml-2 text-[var(--primary)] hover:underline"
            >
              (hide inactive)
            </button>
          )}
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Loading cities...
        </div>
      ) : displayedCities.length === 0 ? (
        <p className="text-sm italic text-[var(--text-muted)]">No cities yet. Add one below.</p>
      ) : (
        <div className="space-y-2">
          {displayedCities.map((city) => (
            <CityRow
              key={city.id}
              city={city}
              isExpanded={expandedCity === city.id}
              onToggle={() => setExpandedCity(expandedCity === city.id ? null : city.id)}
              onRenamed={(id, name) =>
                setCities((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)))
              }
              onDeactivated={(id, active) =>
                setCities((prev) => prev.map((c) => (c.id === id ? { ...c, is_active: active } : c)))
              }
              onDeleted={(id) => setCities((prev) => prev.filter((c) => c.id !== id))}
            />
          ))}
        </div>
      )}

      {/* Add city form */}
      <div className="space-y-3 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="text-xs font-semibold text-[var(--text-secondary)]">Add new city</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[140px] flex-1 space-y-1">
            <label htmlFor="new-city-name" className="text-xs font-semibold text-[var(--text-secondary)]">City name *</label>
            <input
              id="new-city-name"
              type="text"
              value={newCityName}
              onChange={(e) => setNewCityName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCity(); } }}
              placeholder="e.g. Mumbai"
              className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
          </div>
          <div className="min-w-[120px] flex-1 space-y-1">
            <label htmlFor="new-city-state" className="text-xs font-semibold text-[var(--text-secondary)]">State</label>
            <input
              id="new-city-state"
              type="text"
              value={newCityState}
              onChange={(e) => setNewCityState(e.target.value)}
              placeholder="e.g. Maharashtra"
              className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={addCity}
            disabled={!newCityName.trim() || adding}
            className="flex items-center gap-2 self-end rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-40"
          >
            {adding ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
            Add city
          </button>
        </div>
      </div>
    </div>
  );
}
