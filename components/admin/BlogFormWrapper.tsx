'use client';

import dynamic from 'next/dynamic';

const BlogForm = dynamic(() => import("@/components/admin/BlogForm"), {
  ssr: false,
  loading: () => (
    <div className="shimmer h-96 rounded-[var(--radius)] border border-[var(--border)]" />
  ),
});

export default function BlogFormWrapper({ blogId }: { blogId?: string }) {
  return <BlogForm blogId={blogId} />;
}
