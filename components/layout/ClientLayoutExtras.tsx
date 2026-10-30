'use client';

import dynamic from 'next/dynamic';
import CloudSync from '@/components/layout/CloudSync';

const CompareBar = dynamic(() => import('@/components/property/CompareBar'), { ssr: false });

export default function ClientLayoutExtras() {
  return (
    <>
      <CompareBar />
      <CloudSync />
    </>
  );
}
