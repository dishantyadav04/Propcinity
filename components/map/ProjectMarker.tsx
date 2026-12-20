'use client';

import { MapPin } from 'lucide-react';
import { MapMarker, MarkerContent, MarkerPopup } from '@/components/ui/map';

interface ProjectMarkerProps {
  lat: number;
  lng: number;
  name: string;
  priceLabel: string;
}

export default function ProjectMarker({ lat, lng, name, priceLabel }: ProjectMarkerProps) {
  return (
    <MapMarker longitude={lng} latitude={lat} anchor="bottom">
      <MarkerContent>
        <div className="flex flex-col items-center">
          <div className="mb-1.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-xs)] border border-white/20 bg-[var(--surface-dark)] px-2.5 py-1 text-xs font-semibold text-white shadow-[var(--shadow-md)]">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
            <span>{name}</span>
          </div>
          <svg
            width="24"
            height="30"
            viewBox="0 0 26 34"
            aria-hidden="true"
            className="block drop-shadow-sm"
          >
            <path
              d="M13 33 C13 33 1.5 20.5 1.5 12.4 C1.5 6.1 6.7 1 13 1 C19.3 1 24.5 6.1 24.5 12.4 C24.5 20.5 13 33 13 33 Z"
              fill="#FF4500"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="13" cy="12.4" r="4" fill="#FFFFFF" />
          </svg>
        </div>
      </MarkerContent>

      <MarkerPopup closeButton offset={20}>
        <div className="space-y-1 pr-5">
          <p className="text-sm font-bold leading-snug text-[var(--text-primary)]">{name}</p>
          <p className="font-mono text-xs font-semibold text-[var(--primary-strong)]">{priceLabel}</p>
          <p className="text-xs text-[var(--text-muted)]">Project location</p>
        </div>
      </MarkerPopup>
    </MapMarker>
  );
}
