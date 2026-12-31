import { NextRequest, NextResponse } from 'next/server'
import { generateFileKey, uploadToR2 } from '@/lib/r2'
import { isAdminAuthenticated } from '@/lib/admin-auth'

const MAX_SIZE = 5 * 1024 * 1024

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('file')

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file' }, { status: 400 })
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: 'Max 5MB per image' }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  if (buffer.length === 0 || buffer.length > MAX_SIZE) {
    return NextResponse.json({ error: 'Max 5MB per image' }, { status: 400 })
  }

  const isJPEG =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  const isPNG =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  const isWebP =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'

  if (!isJPEG && !isPNG && !isWebP) {
    return NextResponse.json({ error: 'Only JPG, PNG, WebP images allowed' }, { status: 400 })
  }

  const contentType = isJPEG ? 'image/jpeg' : isPNG ? 'image/png' : 'image/webp'
  const safeExt = MIME_TO_EXT[contentType]
  if (!safeExt) {
    return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 })
  }

  try {
    const key = generateFileKey(file.name, safeExt)
    const url = await uploadToR2(buffer, key, contentType)
    return NextResponse.json({ url })
  } catch (err) {
    console.error('[admin/upload] R2 upload failed:', err)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}
