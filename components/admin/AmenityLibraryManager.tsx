'use client';

import { useState, KeyboardEvent } from 'react';
import { X, Plus } from 'lucide-react';
import { getAmenityIconKey, getAmenityName, AMENITY_ICONS } from '@/lib/amenity-icons';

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

    const existingNames = new Set(items.map((i) => getAmenityName(i).toLowerCase()));

    const newEntries: string[] = [];
    for (const part of parts) {
      if (existingNames.has(part.toLowerCase())) continue;
      newEntries.push(part);
      existingNames.add(part.toLowerCase());
    }

    if (newEntries.length === 0) return;

    onChange([...items, ...newEntries]);
    setInput('');
  };

  const remove = (item: string) => onChange(items.filter((i) => i !== item));

  const PreviewIcon = AMENITY_ICONS[getAmenityIconKey(input)];

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const name = getAmenityName(item);
          const Icon = AMENITY_ICONS[getAmenityIconKey(name)];
          return (
            <span
              key={item}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-full text-xs font-medium text-[var(--text-secondary)]"
            >
              <Icon className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
              {name}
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
      <div className="flex gap-2 items-center">
        <span
          className="w-9 h-9 flex items-center justify-center bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] text-[var(--primary)]"
          title="Icon is picked automatically from the amenity name"
        >
          <PreviewIcon className="h-4 w-4" aria-hidden="true" />
        </span>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Enter') { e.preventDefault(); add(); }
          }}
          placeholder={`Add ${label.toLowerCase()}…`}
          className="flex-1 bg-[var(--surface-raised)] border border-[var(--border)] rounded-[var(--radius-xs)] px-3 py-2 text-sm focus:outline-none focus:border-[var(--primary)]"
        />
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
