import WebpConverter from '@/components/admin/WebpConverter'

export default function AdminWebpConverterPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          WebP Image Converter
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Convert JPG, PNG, AVIF, BMP, GIF, SVG, or any browser-supported image into lightweight WebP right in your browser. Download locally or upload directly to Cloudflare R2.
        </p>
      </div>
      <WebpConverter />
    </div>
  )
}
