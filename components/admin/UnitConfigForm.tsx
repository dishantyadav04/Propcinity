'use client';

import { useState } from "react";
import { Plus, Trash2, Maximize, IndianRupee, ImageIcon, X, Zap, Loader2, Lightbulb } from "lucide-react";
import { UnitConfig } from "@/types/project";
import { toast } from "sonner";
import { adminFetch } from '@/lib/admin-fetch';
import { formatBytes, prepareImageForUpload } from '@/lib/image-to-webp';

interface UnitConfigFormProps {
  units: UnitConfig[];
  onChange: (units: UnitConfig[]) => void;
  errors?: Record<string, string[]>;
}

function formatIndianCurrency(num: number): string {
  return num.toLocaleString('en-IN');
}

export default function UnitConfigForm({ units, onChange, errors }: UnitConfigFormProps) {
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [areaInputs, setAreaInputs] = useState<Record<string, string>>({});

  const parseIntInput = (val: string): number | undefined => {
    const n = parseInt(val.replace(/^0+/, ''), 10)
    return isNaN(n) ? undefined : n
  }

  const parseFloatInput = (val: string): number | undefined => {
    const n = parseFloat(val)
    return isNaN(n) ? undefined : n
  }

  const calcPricePerSqft = (price: number, area: number): number => {
    return area > 0 ? Math.round(price / area) : 0;
  }

  const addUnit = () => {
    onChange([...units, {
      id: crypto.randomUUID(),
      type: '2 BHK Apartment',
      area: 1000,
      price: 8500000,
      priceIsPlus: false,
      pricePerSqFt: 8500,
      facing: ['East'],
      highlights: ['Spacious Balcony'],
      minDownpayment: undefined,
      parking: 1,
    }]);
    toast("New config added", { duration: 2500 });
  };

  const removeUnit = (id: string) => {
    onChange(units.filter(u => u.id !== id));
  };

  const updateUnit = (id: string, updates: Partial<UnitConfig>) => {
    onChange(units.map(u => {
      if (u.id !== id) return u;
      const merged = { ...u, ...updates };
      const newPrice = 'price' in updates ? updates.price : merged.price;
      const newArea = 'area' in updates ? updates.area : merged.area;
      const newPricePerSqft = calcPricePerSqft(newPrice ?? 0, newArea ?? 0);
      return { ...merged, pricePerSqFt: newPricePerSqft };
    }));
  };

  const handleFloorPlanUpload = async (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingId(id);

    try {
      const prepared = await prepareImageForUpload(file);
      const formData = new FormData();
      formData.append('file', prepared.file);
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Upload failed');
      }
      const { url } = await res.json();
      updateUnit(id, { floorPlan: url });
      if (prepared.wasConverted) {
        toast.success(`Floor plan uploaded as WebP (${formatBytes(prepared.originalSize)} -> ${formatBytes(prepared.convertedSize)})`);
      }
    } catch (err: unknown) {
      console.error('Floor plan upload failed:', err);
      toast.error(err instanceof Error ? err.message : 'Floor plan upload failed');
    } finally {
      setUploadingId(null);
    }
  };

  const removeFloorPlan = (id: string) => {
    updateUnit(id, { floorPlan: undefined });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-bold text-[var(--text-primary)]">
        Configurations &amp; pricing
      </h3>

      <div className="space-y-4">
        {units.map((unit, idx) => {
          const pricePerSqft = calcPricePerSqft(unit.price ?? 0, unit.area ?? 0);
          const displayPricePerSqft = `${formatIndianCurrency(pricePerSqft)}${unit.priceIsPlus ? '+' : ''}`;

          const typeError = errors?.[`unitConfigs.${idx}.type`]
          const priceError = errors?.[`unitConfigs.${idx}.price`]
          const areaError = errors?.[`unitConfigs.${idx}.area`]
          const parkingError = errors?.[`unitConfigs.${idx}.parking`]
          const minDownpaymentError = errors?.[`unitConfigs.${idx}.min_downpayment`]
          const floorPlanError = errors?.[`unitConfigs.${idx}.floor_plan`]

          return (
          <div key={unit.id} className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">

            {/* Config name + delete */}
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-3">
                <input
                  type="text"
                  aria-label={`Configuration ${idx + 1} type`}
                  value={unit.type}
                  onChange={(e) => updateUnit(unit.id, { type: e.target.value })}
                  placeholder="e.g. 2 BHK Premium, 2 BHK Classic"
                  className={`flex-1 rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-1.5 text-sm font-bold text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${typeError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
                />
                <button
                  type="button"
                  aria-label={`Remove configuration ${idx + 1}`}
                  onClick={() => removeUnit(unit.id)}
                  className="rounded-[var(--radius-xs)] p-1 text-[var(--danger)] transition-colors duration-150 hover:bg-[var(--danger-light)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {typeError && <p data-field-error={`unitConfigs.${idx}.type`} className="text-xs font-semibold text-[var(--danger)]">{typeError.join(', ')}</p>}
            </div>

            {/* Floor Plan Image Upload */}
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Floor plan image
              </span>
              {uploadingId === unit.id ? (
                <div className="flex h-40 w-full items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)]">
                  <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none text-[var(--primary-strong)]" />
                </div>
              ) : unit.floorPlan ? (
                <div className="relative h-40 w-full overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)]">
                  <img
                    src={unit.floorPlan}
                    alt="Floor plan"
                    className="h-full w-full object-contain p-2"
                  />
                  <button
                    type="button"
                    aria-label="Remove floor plan"
                    onClick={() => removeFloorPlan(unit.id)}
                    className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--danger)] text-white transition-opacity hover:opacity-80"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <label className="flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-[var(--radius-xs)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:bg-[var(--primary-light)]/30">
                  <ImageIcon className="mb-2 h-7 w-7 text-[var(--text-muted)]" />
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">Upload floor plan</span>
                  <span className="mt-0.5 text-xs text-[var(--text-muted)]">PNG, JPG up to 5MB</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFloorPlanUpload(unit.id, e)}
                  />
                </label>
              )}
            </div>

            {/* Pricing & Details Grid */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-2">
              {/* Price field with + toggle */}
              <div className="space-y-1">
                <label htmlFor={`unit-price-${unit.id}`} className="text-xs font-semibold text-[var(--text-secondary)]">Price (₹)</label>
                <div className={`flex items-center gap-1 overflow-hidden rounded-[var(--radius-xs)] border bg-[var(--surface)] ${priceError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}>
                  <div className="flex flex-1 items-center gap-1.5 px-2 py-1.5">
                    <IndianRupee className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <input
                      id={`unit-price-${unit.id}`}
                      type="text"
                      inputMode="numeric"
                      value={priceInputs[unit.id] ?? (unit.price ? formatIndianCurrency(unit.price) : '')}
                      onFocus={() => {
                        setPriceInputs(prev => ({ ...prev, [unit.id]: String(unit.price ?? '') }));
                      }}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        setPriceInputs(prev => ({ ...prev, [unit.id]: raw }));
                        const num = parseInt(raw, 10);
                        if (!isNaN(num)) {
                          updateUnit(unit.id, { price: num });
                        }
                      }}
                      onBlur={() => {
                        setPriceInputs(prev => {
                          const next = { ...prev };
                          delete next[unit.id];
                          return next;
                        });
                      }}
                      className="w-full border-none bg-transparent font-mono text-xs text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
                      placeholder="8500000"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => updateUnit(unit.id, { priceIsPlus: !unit.priceIsPlus })}
                    className={`border-l border-[var(--border)] px-2 py-1.5 font-mono text-xs font-bold transition-colors duration-150 ${
                      unit.priceIsPlus
                        ? 'bg-[var(--primary-strong)] text-white'
                        : 'bg-[var(--surface-raised)] text-[var(--text-muted)] hover:bg-[var(--primary-light)]'
                    }`}
                    title="Append + to price"
                  >
                    +
                  </button>
                </div>
                {priceError && <p data-field-error={`unitConfigs.${idx}.price`} className="text-xs font-semibold text-[var(--danger)]">{priceError.join(', ')}</p>}
              </div>

              <div className="space-y-1">
                <label htmlFor={`unit-area-${unit.id}`} className="text-xs font-semibold text-[var(--text-secondary)]">Area (sq.ft)</label>
                <div className={`flex items-center gap-2 rounded-[var(--radius-xs)] border bg-[var(--surface)] px-2 py-1.5 ${areaError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}>
                  <Maximize className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    id={`unit-area-${unit.id}`}
                    type="text"
                    inputMode="decimal"
                    value={areaInputs[unit.id] ?? (unit.area || unit.area === 0 ? String(unit.area) : '')}
                    onFocus={() => {
                      setAreaInputs(prev => ({ ...prev, [unit.id]: String(unit.area ?? '') }));
                    }}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/^\d*\.?\d*$/.test(raw)) {
                        setAreaInputs(prev => ({ ...prev, [unit.id]: raw }));
                        updateUnit(unit.id, { area: parseFloatInput(raw) ?? 0 });
                      }
                    }}
                    onBlur={() => {
                      setAreaInputs(prev => {
                        const next = { ...prev };
                        delete next[unit.id];
                        return next;
                      });
                    }}
                    className="w-full border-none bg-transparent font-mono text-xs text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
                  />
                </div>
                {areaError && <p data-field-error={`unitConfigs.${idx}.area`} className="text-xs font-semibold text-[var(--danger)]">{areaError.join(', ')}</p>}
              </div>

              {/* Price / sq.ft — auto-calculated, read-only */}
              <div className="space-y-1">
                <label htmlFor={`unit-ppsf-${unit.id}`} className="text-xs font-semibold text-[var(--text-secondary)]">Price / sq.ft (₹)</label>
                <div className="flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-1.5 opacity-80">
                  <IndianRupee className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    id={`unit-ppsf-${unit.id}`}
                    type="text"
                    value={displayPricePerSqft}
                    disabled
                    className="w-full cursor-default border-none bg-transparent font-mono text-xs text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
                  />
                </div>
              </div>

              {/* Min Downpayment (formerly maintenance_per_month) */}
              <div className="space-y-1">
                <label htmlFor={`unit-downpayment-${unit.id}`} className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                  <Zap className="h-3 w-3" aria-hidden="true" /> Min downpayment (₹)
                </label>
                <input
                  id={`unit-downpayment-${unit.id}`}
                  aria-label={`Configuration ${idx + 1} minimum downpayment`}
                  type="text"
                  inputMode="numeric"
                  value={unit.minDownpayment ?? ''}
                  onChange={(e) => updateUnit(unit.id, { minDownpayment: parseIntInput(e.target.value) })}
                  className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${minDownpaymentError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
                  placeholder="0"
                />
                {minDownpaymentError && <p data-field-error={`unitConfigs.${idx}.min_downpayment`} className="text-xs font-semibold text-[var(--danger)]">{minDownpaymentError.join(', ')}</p>}
              </div>
            </div>

            {/* Parking */}
            <div className="space-y-1">
              <label htmlFor={`unit-parking-${unit.id}`} className="text-xs font-semibold text-[var(--text-secondary)]">
                Parking spots
              </label>
              <input
                id={`unit-parking-${unit.id}`}
                aria-label={`Configuration ${idx + 1} parking spots`}
                type="text"
                inputMode="numeric"
                value={unit.parking ?? ''}
                onChange={(e) => updateUnit(unit.id, {
                  parking: parseIntInput(e.target.value)
                })}
                placeholder="0"
                className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${parkingError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              />
              {parkingError && <p data-field-error={`unitConfigs.${idx}.parking`} className="text-xs font-semibold text-[var(--danger)]">{parkingError.join(', ')}</p>}
            </div>

            {/* Floor Plan URL field */}
            <div className="space-y-1.5">
              <label htmlFor={`unit-floorplan-url-${unit.id}`} className="text-xs font-semibold text-[var(--text-secondary)]">
                Floor plan image URL
              </label>
              <input
                id={`unit-floorplan-url-${unit.id}`}
                aria-label={`Configuration ${idx + 1} floor plan image URL`}
                type="url"
                value={unit.floorPlan || ''}
                onChange={e => updateUnit(unit.id, { floorPlan: e.target.value })}
                placeholder="https://... (paste image URL or upload via admin)"
                className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none ${floorPlanError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`}
              />
              {floorPlanError && <p data-field-error={`unitConfigs.${idx}.floor_plan`} className="text-xs font-semibold text-[var(--danger)]">{floorPlanError.join(', ')}</p>}
            </div>

            <p className="flex items-start gap-1.5 text-xs italic text-[var(--text-muted)]">
              <Lightbulb className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span>For multiple 2 BHK variants with different areas, add separate configurations (e.g. &quot;2 BHK Classic 950sqft&quot;, &quot;2 BHK Premium 1100sqft&quot;).</span>
            </p>
          </div>
        )})}

        {units.length === 0 && (
          <div className="rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] py-8 text-center text-sm text-[var(--text-muted)]">
            No configurations yet. Click &quot;Add configuration&quot; below to get started.
          </div>
        )}
      </div>

      {/* Add Configuration button at bottom */}
      <button
        type="button"
        onClick={addUnit}
        className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border-2 border-dashed border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:bg-[var(--primary-light)]/30 hover:text-[var(--primary-strong)]"
      >
        <Plus className="h-4 w-4" aria-hidden="true" /> Add configuration
      </button>
    </div>
  );
}
