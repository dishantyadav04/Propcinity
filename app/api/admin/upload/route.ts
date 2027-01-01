import { NextRequest, NextResponse } from 'next/server'
import { generateFileKey, uploadToR2 } from '@/lib/r2'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { convertBufferToWebp, detectImageFormat } from '@/lib/server-image-webp'
import { logger } from '@/lib/logger'

const MAX_RAW_INPUT_BYTES = 15 * 1024 * 1024
const MAX_OUTPUT_BYTES = 5 * 1024 * 1024

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('file')

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file' }, { status: 400 })
  }

  if (file.size === 0 || file.size > MAX_RAW_INPUT_BYTES) {
    return NextResponse.json({ error: 'Source image must be under 15MB' }, { status: 400 })
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer())
  if (rawBuffer.length === 0 || rawBuffer.length > MAX_RAW_INPUT_BYTES) {
    return NextResponse.json({ error: 'Source image must be under 15MB' }, { status: 400 })
  }

  if (!detectImageFormat(rawBuffer)) {
    return NextResponse.json(
      { error: 'Only JPG, PNG, WebP, GIF, AVIF, BMP, and TIFF images allowed' },
      { status: 400 },
    )
  }

  let webpResult
  try {
    webpResult = await convertBufferToWebp(rawBuffer, {
      maxDimension: 2400,
      maxOutputBytes: MAX_OUTPUT_BYTES,
      quality: 85,
    })
  } catch (err) {
    logger.warn('[admin/upload] Image WebP conversion rejected:', { detail: err })
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid image file' },
      { status: 400 },
    )
  }

  try {
    const key = generateFileKey(file.name, 'webp')
    const url = await uploadToR2(webpResult.buffer, key, 'image/webp')
    return NextResponse.json({
      url,
      format: 'webp',
      originalFormat: webpResult.originalFormat,
      originalSize: webpResult.originalSize,
      convertedSize: webpResult.convertedSize,
      converted: webpResult.converted,
    })
  } catch (err) {
    logger.error('[admin/upload] R2 upload failed:', { detail: err })
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}
