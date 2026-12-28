'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'
import {
  convertImageToWebp,
  formatBytes,
  type WebpConversionResult,
} from '@/lib/image-to-webp'

interface ConvertedItem {
  id: string
  originalFile: File
  originalName: string
  originalType: string
  result: WebpConversionResult | null
  previewUrl: string | null
  status: 'converting' | 'done' | 'error'
  error?: string
  uploading?: boolean
  uploadedUrl?: string
}

const MAX_DIMENSION_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Original size', value: null },
  { label: 'Max 2560 px (4K/Hero)', value: 2560 },
  { label: 'Max 1920 px (HD Gallery)', value: 1920 },
  { label: 'Max 1280 px (Cards/Blog)', value: 1280 },
  { label: 'Max 800 px (Thumbnails)', value: 800 },
]

export default function WebpConverter() {
  const [items, setItems] = useState<ConvertedItem[]>([])
  const [qualityPct, setQualityPct] = useState<number>(85)
  const [maxDimension, setMaxDimension] = useState<number | null>(1920)
  const [isDragging, setIsDragging] = useState(false)
  const [reconverting, setReconverting] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewUrlsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const urls = previewUrlsRef.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const trackUrl = (url: string) => {
    previewUrlsRef.current.add(url)
    return url
  }

  const revokeUrl = (url: string | null) => {
    if (!url) return
    URL.revokeObjectURL(url)
    previewUrlsRef.current.delete(url)
  }

  const convertSingle = useCallback(
    async (file: File, qPct: number, maxDim: number | null) => {
      const result = await convertImageToWebp(file, {
        quality: qPct / 100,
        maxDimension: maxDim,
        forceReencode: true,
      })
      const previewUrl = trackUrl(URL.createObjectURL(result.file))
      return { result, previewUrl }
    },
    [],
  )

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList).filter(
        (f) => f.type.startsWith('image/') || /\.(jpe?g|png|gif|bmp|webp|avif|svg|ico|tiff?|jfif)$/i.test(f.name),
      )
      if (incoming.length === 0) {
        toast.error('Please select image files (JPG, PNG, AVIF, BMP, GIF, SVG, WebP, etc.)')
        return
      }

      const pending: ConvertedItem[] = incoming.map((file) => ({
        id: crypto.randomUUID(),
        originalFile: file,
        originalName: file.name,
        originalType: file.type || file.name.split('.').pop()?.toUpperCase() || 'image',
        result: null,
        previewUrl: null,
        status: 'converting',
      }))

      setItems((prev) => [...pending, ...prev])

      await Promise.all(
        pending.map(async (entry) => {
          try {
            const { result, previewUrl } = await convertSingle(entry.originalFile, qualityPct, maxDimension)
            setItems((prev) =>
              prev.map((item) =>
                item.id === entry.id
                  ? { ...item, result, previewUrl, status: 'done', error: undefined }
                  : item,
              ),
            )
          } catch (err) {
            setItems((prev) =>
              prev.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      status: 'error',
                      error: err instanceof Error ? err.message : 'Conversion failed',
                    }
                  : item,
              ),
            )
          }
        }),
      )
    },
    [convertSingle, maxDimension, qualityPct],
  )

  const handleReconvertAll = async () => {
    if (items.length === 0) return
    setReconverting(true)
    try {
      await Promise.all(
        items.map(async (entry) => {
          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id ? { ...item, status: 'converting', error: undefined } : item,
            ),
          )
          try {
            const { result, previewUrl } = await convertSingle(entry.originalFile, qualityPct, maxDimension)
            setItems((prev) =>
              prev.map((item) => {
                if (item.id !== entry.id) return item
                revokeUrl(item.previewUrl)
                return {
                  ...item,
                  result,
                  previewUrl,
                  status: 'done',
                  uploadedUrl: undefined,
                }
              }),
            )
          } catch (err) {
            setItems((prev) =>
              prev.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      status: 'error',
                      error: err instanceof Error ? err.message : 'Conversion failed',
                    }
                  : item,
              ),
            )
          }
        }),
      )
      toast.success('Re-converted all images with updated settings')
    } finally {
      setReconverting(false)
    }
  }

  const downloadItem = (item: ConvertedItem) => {
    if (!item.result || !item.previewUrl) return
    const a = document.createElement('a')
    a.href = item.previewUrl
    a.download = item.result.file.name
    a.click()
  }

  const downloadAll = () => {
    const ready = items.filter((i) => i.status === 'done' && i.result && i.previewUrl)
    if (ready.length === 0) return
    ready.forEach((item, idx) => {
      window.setTimeout(() => downloadItem(item), idx * 140)
    })
  }

  const uploadToR2 = async (item: ConvertedItem) => {
    if (!item.result) return
    if (item.result.convertedSize > 5 * 1024 * 1024) {
      toast.error('Converted WebP is over 5 MB. Lower quality or max dimension and re-convert.')
      return
    }

    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, uploading: true } : i)),
    )
    try {
      const formData = new FormData()
      formData.append('file', item.result.file)
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Upload failed')

      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, uploading: false, uploadedUrl: data.url } : i)),
      )
      toast.success(`Uploaded ${item.result.file.name} to R2`)
    } catch (err) {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, uploading: false } : i)),
      )
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  const copyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(id)
      toast.success('Image URL copied')
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000)
    } catch {
      toast.error('Could not copy URL')
    }
  }

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id)
      if (target) revokeUrl(target.previewUrl)
      return prev.filter((i) => i.id !== id)
    })
  }

  const clearAll = () => {
    items.forEach((i) => revokeUrl(i.previewUrl))
    setItems([])
  }

  const doneItems = items.filter((i) => i.status === 'done' && i.result)
  const totalOriginal = doneItems.reduce((sum, i) => sum + (i.result?.originalSize ?? 0), 0)
  const totalConverted = doneItems.reduce((sum, i) => sum + (i.result?.convertedSize ?? 0), 0)
  const totalSavedPct = totalOriginal > 0 ? Math.round(((totalOriginal - totalConverted) / totalOriginal) * 100) : 0

  return (
    <div className="space-y-6">
      {/* Conversion settings */}
      <div className="grid grid-cols-1 gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 md:grid-cols-3">
        <label className="space-y-2">
          <span className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>WebP quality</span>
            <span className="font-mono text-sm font-bold text-[var(--primary-strong)]">{qualityPct}%</span>
          </span>
          <input
            type="range"
            min={20}
            max={100}
            step={5}
            value={qualityPct}
            onChange={(e) => setQualityPct(Number(e.target.value))}
            className="w-full accent-[var(--primary-strong)]"
          />
          <span className="block text-[11px] text-[var(--text-muted)]">
            80%–85% is ideal for property photos and floor plans.
          </span>
        </label>

        <label className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--text-secondary)]">
            Resize limit (longest edge)
          </span>
          <select
            value={maxDimension === null ? 'original' : String(maxDimension)}
            onChange={(e) => setMaxDimension(e.target.value === 'original' ? null : Number(e.target.value))}
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus:outline-none"
          >
            {MAX_DIMENSION_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.value === null ? 'original' : String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="block text-[11px] text-[var(--text-muted)]">
            Smaller images are never upscaled.
          </span>
        </label>

        <div className="flex flex-col justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">Apply settings</span>
          <button
            type="button"
            onClick={handleReconvertAll}
            disabled={items.length === 0 || reconverting}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:opacity-40"
          >
            {reconverting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Re-convert loaded images
          </button>
          <span className="block text-[11px] text-[var(--text-muted)]">
            Runs 100% locally in your browser; nothing uploads unless you click Upload to R2.
          </span>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          if (e.dataTransfer.files?.length) {
            void handleFiles(e.dataTransfer.files)
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            fileInputRef.current?.click()
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[var(--radius)] border-2 border-dashed px-6 py-12 text-center transition-colors ${
          isDragging
            ? 'border-[var(--primary-strong)] bg-[var(--primary-light)]/60'
            : 'border-[var(--border-strong)] bg-[var(--surface)] hover:border-[var(--primary-strong)] hover:bg-[var(--primary-light)]/20'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.avif,.bmp,.gif,.ico,.jfif,.jpeg,.jpg,.png,.svg,.tif,.tiff,.webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFiles(e.target.files)
              e.target.value = ''
            }
          }}
        />
        <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] text-[var(--primary-strong)]">
          <Upload className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Drop images here or click to browse
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Supports JPG, PNG, AVIF, BMP, GIF, SVG, TIFF, and WebP — single or batch conversion
          </p>
        </div>
      </div>

      {/* Batch summary bar */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">
              {doneItems.length} / {items.length} ready
            </span>
            {totalOriginal > 0 && (
              <>
                <span>·</span>
                <span className="font-mono">
                  {formatBytes(totalOriginal)} -&gt; {formatBytes(totalConverted)}
                </span>
                <span
                  className={`rounded-[var(--radius-xs)] border px-2 py-0.5 font-mono text-[11px] font-bold ${
                    totalSavedPct >= 0
                      ? 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
                      : 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
                  }`}
                >
                  {totalSavedPct >= 0 ? `Saved ${totalSavedPct}%` : `+${Math.abs(totalSavedPct)}%`}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadAll}
              disabled={doneItems.length === 0}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Download all ({doneItems.length})
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Results list */}
      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)]">
                  {item.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.previewUrl}
                      alt={item.result?.file.name ?? item.originalName}
                      className="h-full w-full object-cover"
                    />
                  ) : item.status === 'converting' ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--primary-strong)]" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-[var(--text-muted)]" />
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {item.result ? item.result.file.name : item.originalName}
                  </p>
                  {item.status === 'converting' && (
                    <p className="text-xs text-[var(--text-muted)]">Converting to WebP...</p>
                  )}
                  {item.status === 'error' && (
                    <p className="text-xs font-medium text-[var(--danger)]">{item.error}</p>
                  )}
                  {item.status === 'done' && item.result && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="font-mono">
                        {formatBytes(item.result.originalSize)} -&gt; {formatBytes(item.result.convertedSize)}
                      </span>
                      <span>·</span>
                      <span className="font-mono">
                        {item.result.width}x{item.result.height}
                      </span>
                      <span
                        className={`rounded-[var(--radius-xs)] border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          item.result.savingsPct >= 0
                            ? 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
                            : 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
                        }`}
                      >
                        {item.result.savingsPct >= 0
                          ? `-${item.result.savingsPct}%`
                          : `+${Math.abs(item.result.savingsPct)}%`}
                      </span>
                    </div>
                  )}
                  {item.uploadedUrl && (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <code className="max-w-xs truncate rounded bg-[var(--background)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] sm:max-w-md">
                        {item.uploadedUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyUrl(item.id, item.uploadedUrl!)}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-strong)] hover:bg-[var(--primary-light)]"
                      >
                        {copiedId === item.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedId === item.id ? 'Copied' : 'Copy URL'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {item.status === 'done' && item.result && (
                  <>
                    <button
                      type="button"
                      onClick={() => downloadItem(item)}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => uploadToR2(item)}
                      disabled={item.uploading || Boolean(item.uploadedUrl)}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                    >
                      {item.uploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : item.uploadedUrl ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <CloudUpload className="h-3.5 w-3.5" />
                      )}
                      {item.uploadedUrl ? 'Uploaded' : 'Upload to R2'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Remove ${item.originalName}`}
                  className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-light)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
