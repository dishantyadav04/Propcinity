'use client';

import dynamic from 'next/dynamic';

const ProjectForm = dynamic(() => import("@/components/admin/ProjectForm"), {
  ssr: false,
  loading: () => (
    <div className="shimmer h-96 rounded-[var(--radius)] border border-[var(--border)]" />
  ),
});

export default function ProjectFormWrapper() {
  return <ProjectForm />;
}
