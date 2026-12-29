'use client';

import dynamic from 'next/dynamic';
import { useSelectedLayoutSegment } from 'next/navigation';
import CloudSync from '@/components/layout/CloudSync';

const CompareBar = dynamic(() => import('@/components/property/CompareBar'), { ssr: false });

export default function ClientLayoutExtras() {
  const segment = useSelectedLayoutSegment();
  if (segment === 'admin' || segment === 'agent') return null;
  return (
    <>
      <CompareBar />
      <CloudSync />
    </>
  );
}
