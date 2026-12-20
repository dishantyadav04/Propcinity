'use client';

import { useState, KeyboardEvent } from 'react';
import { X, Plus, AlertCircle } from 'lucide-react';
import {
  AMENITY_ICONS,
  amenityIconLabel,
  resolveAmenityIcon,
  type AmenityIconKey,
} from '@/lib/amenity-icons';

const FALLBACK_ICON_KEY = resolveAmenityIcon('').key;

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
      <p className="text-xs font-semibold text-[var(--text-secondary)]">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const { key, name } = resolveAmenityIcon(item);
          const Icon = AMENITY_ICONS[key];
          return (
            <span
              key={item}
              className="flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
              {name}
              {key === FALLBACK_ICON_KEY && (
                <span className="text-xs font-semibold text-[var(--warning)]">Generic icon, pick one</span>
              )}
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={`Remove ${name}`}
                className="ml-0.5 hover:text-[var(--danger)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          );
        })}
      </div>

      <div className="flex items-start gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            aria-label={`Choose icon for ${label.toLowerCase()}`}
            aria-expanded={showPicker}
            className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--primary-strong)] transition-colors duration-150 hover:border-[var(--primary-strong)]"
          >
            <PreviewIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          {showPicker && (
            <div className="absolute bottom-11 left-0 z-50 max-h-64 w-64 overflow-y-auto rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-2 shadow-[var(--shadow-lg)]">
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
                    className={`flex h-8 w-8 items-center justify-center rounded text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] ${
                      previewKey === key ? 'bg-[var(--primary-light)] ring-1 ring-[var(--primary-strong)] text-[var(--primary-strong)]' : ''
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
            placeholder={`Add ${label.toLowerCase()}...`}
            aria-label={`Add ${label.toLowerCase()}`}
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
          {input.trim() && previewKey === FALLBACK_ICON_KEY && (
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
          className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-2 text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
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
