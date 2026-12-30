import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const runtime = 'nodejs'

export const alt = 'Propcinity: From shortlist to keys, with one advisor beside you'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

async function loadGoogleFontSubsets(
  family: string,
  weight: number,
  text: string,
): Promise<ArrayBuffer[]> {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
    family
  )}:wght@${weight}&text=${encodeURIComponent(text)}`
  const cssRes = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!cssRes.ok) return []
  const css = await cssRes.text()
  const matches = Array.from(
    css.matchAll(/src: url\(([^)]+)\) format\('(?:opentype|truetype)'\)/g),
  )

  const buffers: ArrayBuffer[] = []
  for (const match of matches) {
    if (!match[1]) continue
    const res = await fetch(match[1], { signal: AbortSignal.timeout(5000) })
    if (res.ok) buffers.push(await res.arrayBuffer())
  }
  return buffers
}

export default async function Image() {
  const displayText = 'From shortlist to keys, with one advisor beside you.'
  const bodyText =
    'Choose an apartment, arrange your home loan, book, and reach possession in Pune. Buyers pay ₹0.'

  const logoBase64 = readFileSync(join(process.cwd(), 'public', 'logo.png')).toString('base64')
  const logoDataUri = `data:image/png;base64,${logoBase64}`

  const [bricolageBold, hankenMedium, hankenSemibold, rupeeFallback] = await Promise.all([
    loadGoogleFontSubsets('Bricolage Grotesque', 700, displayText).catch(() => [] as ArrayBuffer[]),
    loadGoogleFontSubsets('Hanken Grotesk', 500, bodyText).catch(() => [] as ArrayBuffer[]),
    loadGoogleFontSubsets(
      'Hanken Grotesk',
      600,
      'Buyers Pay Zero MahaRERA Checked One Dedicated Advisor',
    ).catch(() => [] as ArrayBuffer[]),
    loadGoogleFontSubsets('Noto Sans', 500, '₹').catch(() => [] as ArrayBuffer[]),
  ])

  const fonts = [
    ...bricolageBold.map((data) => ({
      name: 'Bricolage Grotesque',
      data,
      weight: 700 as const,
      style: 'normal' as const,
    })),
    ...hankenMedium.map((data) => ({
      name: 'Hanken Grotesk',
      data,
      weight: 500 as const,
      style: 'normal' as const,
    })),
    ...hankenSemibold.map((data) => ({
      name: 'Hanken Grotesk',
      data,
      weight: 600 as const,
      style: 'normal' as const,
    })),
    ...rupeeFallback.map((data) => ({
      name: 'Noto Sans',
      data,
      weight: 500 as const,
      style: 'normal' as const,
    })),
  ]

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: '#F7F5F0',
          border: '12px solid #161513',
          fontFamily: 'Hanken Grotesk, Noto Sans',
        }}
      >
        {/* Top official brand logo */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <img
            src={logoDataUri}
            alt="Propcinity"
            width={300}
            height={36}
            style={{ objectFit: 'contain' }}
          />
        </div>

        {/* Center editorial thesis */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 920 }}>
          <div
            style={{
              fontFamily: 'Bricolage Grotesque',
              fontWeight: 700,
              fontSize: 64,
              lineHeight: 1.06,
              color: '#161513',
              letterSpacing: '-0.03em',
            }}
          >
            {displayText}
          </div>
          <div
            style={{
              fontFamily: 'Hanken Grotesk, Noto Sans',
              fontWeight: 500,
              fontSize: 28,
              lineHeight: 1.4,
              color: '#4A4742',
            }}
          >
            {bodyText}
          </div>
        </div>

        {/* Bottom specification tags */}
        <div style={{ display: 'flex', gap: 16 }}>
          {['Buyers Pay Zero', 'MahaRERA Checked', 'One Dedicated Advisor'].map((item) => (
            <div
              key={item}
              style={{
                display: 'flex',
                fontFamily: 'Hanken Grotesk, Noto Sans',
                fontWeight: 600,
                fontSize: 20,
                color: '#161513',
                background: '#FFFFFF',
                border: '1.5px solid rgba(22, 21, 19, 0.22)',
                borderRadius: 8,
                padding: '10px 20px',
              }}
            >
              {item}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  )
}
