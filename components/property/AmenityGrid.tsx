'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AMENITY_ICONS, resolveAmenityIcon } from '@/lib/amenity-icons';

interface AmenityGridProps {
  amenities?: string[];
  internalAmenities?: string[];
  externalAmenities?: string[];
}

function AmenityChip({ name: raw }: { name: string }) {
  const { key, name } = resolveAmenityIcon(raw);
  const Icon = AMENITY_ICONS[key];
  return (
    <div className="inline-flex items-center gap-2 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-xs)] px-3 py-2 whitespace-nowrap">
      <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
      <span className="text-xs font-medium text-[var(--text-primary)]">{name}</span>
    </div>
  );
}

function AmenitySection({ title, items }: { title: string; items: string[] }) {
  const INITIAL_SHOW = 8;
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return null;
  const visible = expanded ? items : items.slice(0, INITIAL_SHOW);
  const hasMore = items.length > INITIAL_SHOW;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-[var(--text-muted)]">{title}</p>
      <div className="flex flex-wrap gap-2">
        {visible.map((item) => (
          <AmenityChip key={item} name={item} />
        ))}
      </div>
      {hasMore && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline mt-1"
        >
          {expanded ? (
            <><ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> Show less</>
          ) : (
            <><ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> Show {items.length - INITIAL_SHOW} more</>
          )}
        </button>
      )}
    </div>
  );
}

export default function AmenityGrid({ amenities, internalAmenities, externalAmenities }: AmenityGridProps) {
  if (internalAmenities?.length || externalAmenities?.length) {
    return (
      <div className="space-y-6">
        <AmenitySection title="Internal Amenities" items={internalAmenities ?? []} />
        <AmenitySection title="External Amenities" items={externalAmenities ?? []} />
      </div>
    );
  }

  if (!amenities?.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {amenities.map((a) => <AmenityChip key={a} name={a} />)}
      </div>
    </div>
  );
}
