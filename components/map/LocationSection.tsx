'use client';

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { NearbyPlace } from "@/lib/overpass";
import { ManualNearbyLocation } from "@/types/project";
import NearbyPlacesList from "@/components/map/NearbyPlacesList";
import Skeleton from "@/components/ui/Skeleton";
import { MapPin, Navigation, ExternalLink } from "lucide-react";
import { NEARBY_CATEGORY_ICONS, NEARBY_CATEGORY_LABELS } from "@/lib/nearby-icons";

const MapView = dynamic(() => import("@/components/map/MapView"), {
  ssr: false,
  loading: () => <Skeleton className="h-[320px] w-full rounded-[var(--radius)]" />
});

interface LocationSectionProps {
  lat: number;
  lng: number;
  projectName: string;
  priceLabel: string;
  location: string;
  city: string;
  nearbyLocations?: ManualNearbyLocation[];
}

export default function LocationSection({
  lat, lng, projectName, priceLabel, location, city, nearbyLocations = []
}: LocationSectionProps) {
  const [activeTab, setActiveTab] = useState<'map' | 'nearby'>('map');
  const [autoPlaces, setAutoPlaces] = useState<NearbyPlace[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchPlaces = async () => {
      try {
        const response = await fetch(`/api/nearby?lat=${lat}&lng=${lng}&radius=3000`);
        const data = await response.json();
        setAutoPlaces(data.places || []);
      } catch (e) {
        console.error("Failed to fetch nearby places", e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchPlaces();
  }, [lat, lng]);

  // Group manual locations by category
  const grouped = nearbyLocations.reduce((acc, loc) => {
    if (!acc[loc.category]) acc[loc.category] = [];
    acc[loc.category].push(loc);
    return acc;
  }, {} as Record<string, ManualNearbyLocation[]>);

  return (
    <section className="space-y-4">
      <p className="text-sm text-[var(--text-muted)]">
        {location}, {city}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Sub-tabs */}
        <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-0.5">
          {(['map', 'nearby'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-pressed={activeTab === tab}
              className={`px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-xs)] transition-colors duration-150 flex items-center gap-1.5 ${
                activeTab === tab
                  ? 'bg-[var(--surface-dark)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab === 'map' ? <><MapPin className="w-3.5 h-3.5" aria-hidden="true" /> Map</> : <><Navigation className="w-3.5 h-3.5" aria-hidden="true" /> Nearby</>}
            </button>
          ))}
        </div>

        {/* Open in Maps link */}
        <a
          href={`https://maps.google.com/?q=${lat},${lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
        >
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          Open in Maps
        </a>
      </div>

      {/* Map tab */}
      {activeTab === 'map' && (
        <MapView lat={lat} lng={lng} projectName={projectName} priceLabel={priceLabel} />
      )}

      {/* Nearby tab */}
      {activeTab === 'nearby' && (
        <div className="space-y-6">
          {/* Manual admin-entered locations */}
          {nearbyLocations.length > 0 && (
            <div className="space-y-4">
              {Object.entries(grouped).map(([cat, items]) => {
                const Icon = NEARBY_CATEGORY_ICONS[cat as ManualNearbyLocation['category']];
                return (
                  <div key={cat}>
                    <p className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                      {NEARBY_CATEGORY_LABELS[cat as ManualNearbyLocation['category']]}
                    </p>
                    <div className="space-y-1.5">
                      {items.map(loc => (
                        <div key={loc.id}
                          className="flex items-center justify-between py-2.5 px-3.5 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-xs)]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon className="h-4 w-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                            <span className="text-sm font-medium text-[var(--text-primary)] truncate">{loc.name}</span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[var(--primary-strong)] bg-[var(--primary-light)] border border-[var(--primary-strong)]/20 px-2 py-0.5 rounded-[var(--radius-xs)] shrink-0">
                            {loc.distance}
                            {typeof loc.durationMinutes === 'number' ? ` · ${loc.durationMinutes} min` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Auto-fetched Overpass places */}
          {nearbyLocations.length > 0 && autoPlaces.length > 0 && (
            <div className="border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold text-[var(--text-muted)] mb-3">
                More nearby (auto-detected)
              </p>
            </div>
          )}
          <NearbyPlacesList places={autoPlaces} isLoading={isLoading} />
        </div>
      )}
    </section>
  );
}
