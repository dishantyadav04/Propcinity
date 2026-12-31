import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import BlogFormWrapper from "@/components/admin/BlogFormWrapper";
import BreadcrumbLabel from "@/components/admin/BreadcrumbLabel";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import { adminGetBlogById } from "@/services/blogs";

export default async function EditBlogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token || !(await verifySessionToken(token))) {
    redirect("/login");
  }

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
