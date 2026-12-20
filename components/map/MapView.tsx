'use client';

import dynamic from 'next/dynamic';
import Skeleton from '@/components/ui/Skeleton';
import { cn } from '@/lib/utils';

interface MapViewProps {
  lat: number;
  lng: number;
  projectName: string;
  priceLabel: string;
  zoom?: number;
  className?: string;
}

const ProjectMapInner = dynamic(
  () => import('./ProjectMapInner'),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[340px] w-full rounded-[var(--radius)]" />,
  }
);

export default function MapView({
  lat,
  lng,
  projectName,
  priceLabel,
  zoom = 14,
  className,
}: MapViewProps) {
  return (
    <div
      className={cn(
        'relative z-10 h-[340px] w-full overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)]',
        className
      )}
    >
      <ProjectMapInner
        lat={lat}
        lng={lng}
        projectName={projectName}
        priceLabel={priceLabel}
        zoom={zoom}
        interactive={true}
      />
    </div>
  );
}
