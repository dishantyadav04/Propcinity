import { describe, it, expect, vi, beforeEach } from 'vitest'
import sharp from 'sharp'
import { NextRequest } from 'next/server'
import { convertBufferToWebp, detectImageFormat } from '@/lib/server-image-webp'

const isAdminAuthenticated = vi.fn(async () => true)
const uploadToR2 = vi.fn(async (_buf: Buffer, key: string, _contentType: string) => `https://images.propcinity.in/${key}`)

vi.mock('@/lib/admin-auth', () => ({
  isAdminAuthenticated: (...args: unknown[]) => isAdminAuthenticated(...(args as [])),
}))

vi.mock('@/lib/r2', () => ({
  generateFileKey: (originalName: string, extOverride?: string) => {
    const ext = extOverride || 'webp'
    const base = originalName.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]/g, '-')
    return `projects/test-uuid-${base}.${ext}`
  },
  uploadToR2: (...args: unknown[]) => uploadToR2(...(args as [Buffer, string, string])),
}))

describe('server-side automatic WebP conversion', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)
  })

  it('converts PNG, JPEG, and GIF buffers into valid WebP buffers', async () => {
    const base = sharp({
      create: { width: 64, height: 48, channels: 4, background: { r: 224, g: 90, b: 43, alpha: 1 } },
    })

    const pngBuf = await base.clone().png().toBuffer()
    const jpegBuf = await base.clone().jpeg().toBuffer()
    const gifBuf = await base.clone().gif().toBuffer()

    expect(detectImageFormat(pngBuf)).toBe('png')
    expect(detectImageFormat(jpegBuf)).toBe('jpeg')
    expect(detectImageFormat(gifBuf)).toBe('gif')

    for (const [buf, expectedFormat] of [
      [pngBuf, 'png'],
      [jpegBuf, 'jpeg'],
      [gifBuf, 'gif'],
    ] as const) {
      const result = await convertBufferToWebp(buf)
      expect(result.originalFormat).toBe(expectedFormat)
      expect(result.converted).toBe(true)
      expect(detectImageFormat(result.buffer)).toBe('webp')
      expect(result.width).toBe(64)
      expect(result.height).toBe(48)
    }
  })

  it('rejects spoofed non-image buffers even if named .png or .jpg', async () => {
    const fakePng = Buffer.from('not really a png file at all')
    expect(detectImageFormat(fakePng)).toBeNull()
    await expect(convertBufferToWebp(fakePng)).rejects.toThrow(/Only JPG, PNG, WebP/i)
  })

  it('POST /api/admin/upload automatically converts uploaded PNG into .webp on R2', async () => {
    const pngBuf = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 30, g: 120, b: 200 } },
    })
      .png()
      .toBuffer()

    const formData = new FormData()
    formData.append('file', new File([new Uint8Array(pngBuf)], 'tower-elevation.png', { type: 'image/png' }))

    const req = new NextRequest('http://localhost/api/admin/upload', {
      method: 'POST',
      body: formData,
    })

    const { POST } = await import('@/app/api/admin/upload/route')
    const res = await POST(req)
    expect(res.status).toBe(200)

    const json = await res.json()
    expect(json.format).toBe('webp')
    expect(json.originalFormat).toBe('png')
    expect(json.converted).toBe(true)
    expect(json.url).toMatch(/\.webp$/)

    expect(uploadToR2).toHaveBeenCalledTimes(1)
    const [uploadedBuf, uploadedKey, uploadedMime] = uploadToR2.mock.calls[0]
    expect(detectImageFormat(uploadedBuf)).toBe('webp')
    expect(uploadedKey).toMatch(/\.webp$/)
    expect(uploadedMime).toBe('image/webp')
  })
})
