'use client';

import { useState, KeyboardEvent } from 'react';
import { X, Plus, AlertCircle } from 'lucide-react';
import {
  AMENITY_ICONS,
  amenityIconLabel,
  resolveAmenityIcon,
  type AmenityIconKey,
} from '@/lib/amenity-icons';

interface AmenityLibraryManagerProps {
  selectedInternal: string[];
  selectedExternal: string[];
  onChangeInternal: (items: string[]) => void;
  onChangeExternal: (items: string[]) => void;
}

function TagInput({
  label,
  items,
  onChange,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const [input, setInput] = useState('');
  // null = follow the name-based guess; a key = admin override.
  const [selectedKey, setSelectedKey] = useState<AmenityIconKey | null>(null);
  const [showPicker, setShowPicker] = useState(false);

  const autoKey = resolveAmenityIcon(input).key;
  const previewKey = selectedKey ?? autoKey;
  const PreviewIcon = AMENITY_ICONS[previewKey];

  const add = () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    // Split on commas (and newlines, in case of paste) so a batch like
    // "Digital Lock, Video Door Panel, Vitrified Tiles" becomes multiple
    // separate values instead of one combined string.
    const parts = trimmed
      .split(/[,\n]/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length === 0) return;

    const existingNames = new Set(items.map((i) => resolveAmenityIcon(i).name.toLowerCase()));

    const newEntries: string[] = [];
    for (const part of parts) {
      if (existingNames.has(part.toLowerCase())) continue;
      // A single manual entry respects the chosen icon; a batch guesses per item.
      const key = parts.length === 1 ? previewKey : resolveAmenityIcon(part).key;
      newEntries.push(`${key}::${part}`);
      existingNames.add(part.toLowerCase());
    }

    if (newEntries.length === 0) return;

    onChange([...items, ...newEntries]);
    setInput('');
    setSelectedKey(null);
    setShowPicker(false);
  };

  const remove = (item: string) => onChange(items.filter((i) => i !== item));

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const { key, name } = resolveAmenityIcon(item);
          const Icon = AMENITY_ICONS[key];
          return (
            <span
              key={item}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-full text-xs font-medium text-[var(--text-secondary)]"
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
              {name}
              {key === 'sparkles' && (
                <span className="text-xs font-semibold text-[var(--warning)]">Generic icon, pick one</span>
              )}
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={`Remove ${name}`}
                className="hover:text-[var(--danger)] ml-0.5"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          );
        })}
      </div>

      <div className="flex gap-2 items-start">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            aria-label={`Choose icon for ${label.toLowerCase()}`}
            aria-expanded={showPicker}
            className="w-9 h-9 flex items-center justify-center bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] text-[var(--primary)] hover:border-[var(--primary)] transition-colors"
          >
            <PreviewIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          {showPicker && (
            <div className="absolute bottom-11 left-0 z-50 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)] shadow-lg p-2 w-64 max-h-64 overflow-y-auto">
              <div className="flex flex-wrap gap-1">
                {Object.entries(AMENITY_ICONS).map(([key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={amenityIconLabel(key)}
                    aria-pressed={previewKey === key}
                    onClick={() => {
                      setSelectedKey(key as AmenityIconKey);
                      setShowPicker(false);
                    }}
                    className={`w-8 h-8 flex items-center justify-center rounded text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition-colors ${
                      previewKey === key ? 'bg-[var(--primary-glow)] ring-1 ring-[var(--primary)] text-[var(--primary)]' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-1">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
              if (e.key === 'Enter') { e.preventDefault(); add(); }
              if (e.key === 'Escape') setShowPicker(false);
            }}
            placeholder={`Add ${label.toLowerCase()}…`}
            className="w-full bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus:border-[var(--primary)]"
          />
          {input.trim() && previewKey === 'sparkles' && (
            <p className="flex items-center gap-1 text-xs font-semibold text-[var(--warning)]">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              Generic icon, pick one
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={add}
          disabled={!input.trim()}
          aria-label={`Add ${label.toLowerCase()}`}
          className="px-3 py-2 bg-[var(--primary)] text-white rounded-[var(--radius-xs)] hover:opacity-90 disabled:opacity-40"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default function AmenityLibraryManager({
  selectedInternal,
  selectedExternal,
  onChangeInternal,
  onChangeExternal,
}: AmenityLibraryManagerProps) {
  return (
    <div className="space-y-6">
      <TagInput label="Internal Amenities" items={selectedInternal} onChange={onChangeInternal} />
      <TagInput label="External Amenities" items={selectedExternal} onChange={onChangeExternal} />
    </div>
  );
}
