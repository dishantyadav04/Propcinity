export interface WebpConversionOptions {
  /** Output WebP quality from 0.1 to 1.0 (default 0.85). */
  quality?: number
  /** Optional max width or height in pixels; preserves aspect ratio and never upscales. */
  maxDimension?: number | null
  /** Even if input is already WebP, force re-encoding (useful when changing quality/resize). */
  forceReencode?: boolean
}

export interface WebpConversionResult {
  file: File
  originalSize: number
  convertedSize: number
  width: number
  height: number
  wasConverted: boolean
  savingsPct: number
}

/** Replace or append `.webp` extension on any filename. */
export function toWebpFilename(filename: string): string {
  const trimmed = filename.trim() || 'image'
  const withoutExt = trimmed.replace(/\.[^/.]+$/, '')
  return `${withoutExt || 'image'}.webp`
}

/** Compute aspect-preserving target dimensions without ever upscaling. */
export function computeResizeDimensions(
  width: number,
  height: number,
  maxDimension?: number | null,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width))
  const safeH = Math.max(1, Math.round(height))
  if (!maxDimension || maxDimension <= 0) {
    return { width: safeW, height: safeH }
  }
  const longest = Math.max(safeW, safeH)
  if (longest <= maxDimension) {
    return { width: safeW, height: safeH }
  }
  const scale = maxDimension / longest
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  }
}

/** Format byte size into a compact human-readable label. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

/** Percentage saved relative to original size (can be negative if larger). */
export function computeSavingsPct(originalSize: number, convertedSize: number): number {
  if (originalSize <= 0) return 0
  return Math.round(((originalSize - convertedSize) / originalSize) * 100)
}

function loadImageElement(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new window.Image()
    img.decoding = 'async'
    img.onload = () => {
      const width = img.naturalWidth || img.width
      const height = img.naturalHeight || img.height
      if (!width || !height) {
        URL.revokeObjectURL(objectUrl)
        reject(new Error('Image has invalid dimensions'))
        return
      }
      resolve({
        source: img,
        width,
        height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error(`Could not decode image "${file.name}" in this browser`))
    }
    img.src = objectUrl
  })
}

async function decodeImage(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}> {
  // SVG decodes reliably through HTMLImageElement; createImageBitmap does not support SVG everywhere.
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
  if (!isSvg && typeof window !== 'undefined' && typeof window.createImageBitmap === 'function') {
    try {
      const bitmap = await window.createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      }
    } catch {
      // Fall back to HTMLImageElement for formats createImageBitmap cannot decode.
    }
  }
  return loadImageElement(file)
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser failed to encode WebP image'))
          return
        }
        resolve(blob)
      },
      'image/webp',
      quality,
    )
  })
}

/**
 * Convert any browser-supported image (JPG, PNG, AVIF, BMP, GIF, SVG, TIFF, WebP, etc.)
 * into an optimized WebP File directly in the browser.
 */
export async function convertImageToWebp(
  file: File,
  options: WebpConversionOptions = {},
): Promise<WebpConversionResult> {
  const quality = Math.max(0.1, Math.min(1, options.quality ?? 0.85))
  const maxDimension = options.maxDimension ?? null
  const isAlreadyWebp = file.type === 'image/webp' || /\.webp$/i.test(file.name)

  if (isAlreadyWebp && !options.forceReencode && !maxDimension) {
    const decoded = await decodeImage(file)
    const { width, height } = decoded
    decoded.cleanup()
    return {
      file,
      originalSize: file.size,
      convertedSize: file.size,
      width,
      height,
      wasConverted: false,
      savingsPct: 0,
    }
  }

  const decoded = await decodeImage(file)
  try {
    const target = computeResizeDimensions(decoded.width, decoded.height, maxDimension)
    const canvas = document.createElement('canvas')
    canvas.width = target.width
    canvas.height = target.height

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context is unavailable')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height)

    const blob = await canvasToWebpBlob(canvas, quality)
    // Verify the browser actually encoded WebP (some very old browsers silently fall back to PNG).
    if (blob.type !== 'image/webp') {
      throw new Error('This browser does not support WebP encoding')
    }

    const webpFile = new File([blob], toWebpFilename(file.name), {
      type: 'image/webp',
      lastModified: Date.now(),
    })

    return {
      file: webpFile,
      originalSize: file.size,
      convertedSize: webpFile.size,
      width: target.width,
      height: target.height,
      wasConverted: true,
      savingsPct: computeSavingsPct(file.size, webpFile.size),
    }
  } finally {
    decoded.cleanup()
  }
}

/**
 * Prepare an admin-selected image for upload to `/api/admin/upload`:
 * - Converts JPG/PNG/AVIF/BMP/GIF/SVG/etc. to WebP (default max 2400px, quality 0.85).
 * - If conversion still exceeds `maxUploadBytes` (5MB), retries at lower quality automatically.
 * - Falls back to original file only if it is already JPG/PNG/WebP under the size limit.
 */
export async function prepareImageForUpload(
  file: File,
  options?: {
    quality?: number
    maxDimension?: number
    maxUploadBytes?: number
  },
): Promise<WebpConversionResult> {
  const maxUploadBytes = options?.maxUploadBytes ?? 5 * 1024 * 1024
  const maxDimension = options?.maxDimension ?? 2400
  const initialQuality = options?.quality ?? 0.85

  try {
    let result = await convertImageToWebp(file, {
      quality: initialQuality,
      maxDimension,
      forceReencode: file.size > maxUploadBytes,
    })

    // If a massive image is still > 5MB after first pass, step down quality once more.
    if (result.convertedSize > maxUploadBytes) {
      result = await convertImageToWebp(file, {
        quality: 0.72,
        maxDimension: 1920,
        forceReencode: true,
      })
    }

    // If input was already WebP and smaller than re-encoded output (without exceeding cap), keep original.
    if (
      (file.type === 'image/webp' || /\.webp$/i.test(file.name)) &&
      file.size <= maxUploadBytes &&
      result.convertedSize >= file.size
    ) {
      return {
        file,
        originalSize: file.size,
        convertedSize: file.size,
        width: result.width,
        height: result.height,
        wasConverted: false,
        savingsPct: 0,
      }
    }

    return result
  } catch (err) {
    // Allow direct upload fallback only for formats the server already accepts directly.
    const serverAccepted = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    if (serverAccepted && file.size <= maxUploadBytes) {
      return {
        file,
        originalSize: file.size,
        convertedSize: file.size,
        width: 0,
        height: 0,
        wasConverted: false,
        savingsPct: 0,
      }
    }
    throw err
  }
}
