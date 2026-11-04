import BlogFormWrapper from "@/components/admin/BlogFormWrapper";
import BreadcrumbLabel from "@/components/admin/BreadcrumbLabel";
import { adminGetBlogById } from "@/services/blogs";

export default async function EditBlogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const blog = await adminGetBlogById(id).catch(() => null);

  return (
    <div className="space-y-8">
      <BreadcrumbLabel label={blog?.title ?? "Blog post"} />
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>Edit Blog Post</h1>
        <p className="text-sm text-[var(--text-muted)]">Update your blog post content and settings</p>
      </div>
      <BlogFormWrapper blogId={id} />
    </div>
  );
}
