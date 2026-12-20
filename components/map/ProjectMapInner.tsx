'use client';

import { useEffect } from 'react';
import { Map, MapControls, MapMarker, MarkerContent, useMap } from '@/components/ui/map';
import ProjectMarker from '@/components/map/ProjectMarker';

interface Props {
  lat: number;
  lng: number;
  projectName?: string;
  priceLabel?: string;
  zoom?: number;
  interactive?: boolean;
}

function RecenterMap({ lat, lng }: { lat: number; lng: number }) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded) return;
    const current = map.getCenter();
    if (Math.abs(current.lng - lng) < 1e-6 && Math.abs(current.lat - lat) < 1e-6) return;
    map.jumpTo({ center: [lng, lat] });
  }, [lat, lng, map, isLoaded]);

  return null;
}

export default function ProjectMapInner({
  lat,
  lng,
  projectName,
  priceLabel,
  zoom = 14,
  interactive = true,
}: Props) {
  return (
    <Map
      center={[lng, lat]}
      zoom={zoom}
      theme="light"
      scrollZoom={false}
      dragPan={interactive}
      doubleClickZoom={interactive}
      touchZoomRotate={interactive}
      className="h-full w-full"
    >
      {projectName && priceLabel ? (
        <ProjectMarker lat={lat} lng={lng} name={projectName} priceLabel={priceLabel} />
      ) : (
        <MapMarker longitude={lng} latitude={lat} anchor="bottom">
          <MarkerContent>
            <svg width="24" height="30" viewBox="0 0 26 34" aria-hidden="true" className="block drop-shadow-sm">
              <path
                d="M13 33 C13 33 1.5 20.5 1.5 12.4 C1.5 6.1 6.7 1 13 1 C19.3 1 24.5 6.1 24.5 12.4 C24.5 20.5 13 33 13 33 Z"
                fill="#FF4500"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="13" cy="12.4" r="4" fill="#FFFFFF" />
            </svg>
          </MarkerContent>
        </MapMarker>
      )}
      {interactive && <MapControls position="top-right" showZoom showFullscreen />}
      <RecenterMap lat={lat} lng={lng} />
    </Map>
  );
}
