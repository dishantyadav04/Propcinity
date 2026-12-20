import { NearbyPlace, formatDistance } from "@/lib/overpass";
import Skeleton from "@/components/ui/Skeleton";
import { NEARBY_CATEGORY_ICONS } from "@/lib/nearby-icons";
import type { LucideIcon } from "lucide-react";

interface NearbyPlacesListProps {
  places: NearbyPlace[];
  isLoading: boolean;
}

const TYPE_ORDER: NearbyPlace['type'][] = ['it_park', 'metro', 'school', 'hospital', 'mall', 'park'];
const TYPE_LABELS: Record<string, { label: string, color: string, icon: LucideIcon }> = {
  it_park:  { label: 'IT Parks', color: 'text-[var(--success)]', icon: NEARBY_CATEGORY_ICONS.it_park },
  metro:    { label: 'Metro Stations', color: 'text-[var(--primary-strong)]', icon: NEARBY_CATEGORY_ICONS.metro },
  school:   { label: 'Schools', color: 'text-[#1D4ED8]', icon: NEARBY_CATEGORY_ICONS.school },
  hospital: { label: 'Hospitals', color: 'text-[var(--danger)]', icon: NEARBY_CATEGORY_ICONS.hospital },
  mall:     { label: 'Shopping Malls', color: 'text-[var(--warning)]', icon: NEARBY_CATEGORY_ICONS.mall },
  park:     { label: 'Public Parks', color: 'text-[var(--success)]', icon: NEARBY_CATEGORY_ICONS.park }
};

export default function NearbyPlacesList({ places, isLoading }: NearbyPlacesListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  const safeList = Array.isArray(places) ? places : [];

  if (safeList.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-[var(--text-muted)]">No nearby places found within 3km</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {TYPE_ORDER.map(type => {
        const typePlaces = safeList.filter(p => p.type === type);
        if (typePlaces.length === 0) return null;
        const config = TYPE_LABELS[type];

        return (
          <div key={type} className="space-y-2.5">
            <h4 className={`text-xs font-semibold flex items-center gap-2 ${config.color}`}>
              <config.icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{config.label}</span>
            </h4>
            <div className="space-y-1.5">
              {typePlaces.map(place => (
                <div 
                  key={place.id}
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-xs)] px-3.5 py-2.5 flex items-center justify-between gap-4"
                >
                  <span className="text-sm text-[var(--text-primary)] font-medium line-clamp-1 flex-1">
                    {place.name}
                  </span>
                  <span className={`font-mono text-xs font-semibold shrink-0 ${config.color}`}>
                    {formatDistance(place.distance || 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
