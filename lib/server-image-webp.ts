import sharp from 'sharp'

export type SupportedInputImageFormat =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'gif'
  | 'bmp'
  | 'tiff'
  | 'avif'

export interface ServerWebpResult {
  buffer: Buffer
  originalFormat: SupportedInputImageFormat
  originalSize: number
  convertedSize: number
  converted: boolean
  width: number
  height: number
}

const MAX_INPUT_PIXELS = 40_000_000
const DEFAULT_MAX_DIMENSION = 2400
const DEFAULT_MAX_OUTPUT_BYTES = 5 * 1024 * 1024

/**
 * Validate image type by inspecting full magic bytes (never filename extension or MIME header).
 */
export function detectImageFormat(buffer: Buffer): SupportedInputImageFormat | null {
  if (buffer.length < 4) return null

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg'
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png'
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp'
  }

  // GIF: GIF87a or GIF89a
  if (buffer.length >= 6) {
    const sig = buffer.subarray(0, 6).toString('ascii')
    if (sig === 'GIF87a' || sig === 'GIF89a') {
      return 'gif'
    }
  }

  // BMP: 42 4D ("BM")
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return 'bmp'
  }

  // TIFF: little-endian (II*\0) or big-endian (MM\0*)
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
    (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a)
  ) {
    return 'tiff'
  }

  // AVIF / HEIF ISO BMFF container: ....ftyp<brand>
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii')
    if (['avif', 'avis', 'heic', 'heix', 'hevc', 'mif1'].includes(brand)) {
      return 'avif'
    }
  }

  return null
}

/**
 * Automatically convert any magic-byte-verified image buffer into an optimized WebP buffer:
 * - Auto-rotates based on EXIF and strips EXIF/GPS metadata.
 * - Caps dimensions to `maxDimension` without upscaling.
 * - Steps down quality if needed so output stays within `maxOutputBytes` (default 5 MB).
 */
export async function convertBufferToWebp(
  input: Buffer,
  options?: {
    maxDimension?: number
    maxOutputBytes?: number
    quality?: number
  },
): Promise<ServerWebpResult> {
  const originalFormat = detectImageFormat(input)
  if (!originalFormat) {
    throw new Error('Only JPG, PNG, WebP, GIF, AVIF, BMP, and TIFF images are allowed')
  }

  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_DIMENSION
  const maxOutputBytes = options?.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES
  const quality = Math.max(10, Math.min(100, options?.quality ?? 85))

  const meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()
  const srcWidth = meta.width ?? 0
  const srcHeight = meta.height ?? 0
  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Invalid or corrupted image file')
  }

  const encode = async (dim: number, q: number) => {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: dim,
        height: dim,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: q, effort: 4 })
      .toBuffer({ resolveWithObject: true })

    return { buffer: data, width: info.width, height: info.height }
  }

  let output = await encode(maxDimension, quality)

  if (output.buffer.length > maxOutputBytes) {
    output = await encode(Math.min(maxDimension, 1920), 72)
  }
  if (output.buffer.length > maxOutputBytes) {
    output = await encode(Math.min(maxDimension, 1600), 60)
  }

  // If the input was already a compact WebP within dimension/size limits and re-encoding grew it,
  // keep the smaller WebP while guaranteeing valid WebP magic bytes.
  const inputWithinLimits =
    originalFormat === 'webp' &&
    input.length <= maxOutputBytes &&
    srcWidth <= maxDimension &&
    srcHeight <= maxDimension &&
    !meta.exif

  if (inputWithinLimits && output.buffer.length >= input.length) {
    return {
      buffer: input,
      originalFormat,
      originalSize: input.length,
      convertedSize: input.length,
      converted: false,
      width: srcWidth,
      height: srcHeight,
    }
  }

  if (output.buffer.length > maxOutputBytes) {
    throw new Error('Converted WebP image still exceeds the 5MB upload limit')
  }

  return {
    buffer: output.buffer,
    originalFormat,
    originalSize: input.length,
    convertedSize: output.buffer.length,
    converted: true,
    width: output.width,
    height: output.height,
  }
}
