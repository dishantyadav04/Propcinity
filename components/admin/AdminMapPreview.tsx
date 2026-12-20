'use client';

import dynamic from 'next/dynamic';

interface AdminMapPreviewProps {
  lat: number;
  lng: number;
}

const AdminMapPreviewInner = dynamic(
  () => import('@/components/map/ProjectMapInner'),
  {
    ssr: false,
    loading: () => (
      <div className="shimmer flex h-[200px] w-full items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)]">
        <span className="text-xs font-medium text-[var(--text-secondary)]">Loading map...</span>
      </div>
    ),
  }
);

export default function AdminMapPreview({ lat, lng }: AdminMapPreviewProps) {
  return (
    <div
      className="relative z-10 h-[200px] w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]"
      style={{ touchAction: 'pan-y' }}
    >
      <AdminMapPreviewInner lat={lat} lng={lng} zoom={15} interactive={false} />
    </div>
  );
}
