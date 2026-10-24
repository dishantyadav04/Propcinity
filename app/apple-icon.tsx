import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

// Satori (behind ImageResponse) can't read next/font's CSS variables — it needs
// raw font bytes. Fetch Syne Extra Bold (the site's display family, weight 800)
// from Google Fonts, mirroring app/opengraph-image.tsx.
async function loadGoogleFont(family: string, weight: number, text: string) {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
    family
  )}:wght@${weight}&text=${encodeURIComponent(text)}`
  const css = await (await fetch(url)).text()
  const match = css.match(/src: url\(([^)]+)\) format\('(?:opentype|truetype)'\)/)

  if (match?.[1]) {
    const res = await fetch(match[1])
    if (res.ok) return res.arrayBuffer()
  }
  throw new Error(`Failed to load font: ${family}`)
}

export default async function AppleIcon() {
  const syneExtraBold = await loadGoogleFont('Syne', 800, 'PC')

  return new ImageResponse(
    (
      <div
        style={{
          width: 180,
          height: 180,
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {/* Full-bleed mark: wide Syne ExtraBold "PC", no border or rounding */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            fontFamily: 'Syne',
            fontWeight: 800,
            fontSize: 75,
            lineHeight: 1,
            letterSpacing: '-4px',
          }}
        >
          <span style={{ color: '#FF4500' }}>P</span>
          <span style={{ color: '#141414' }}>C</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: 'Syne', data: syneExtraBold, weight: 800, style: 'normal' }],
    }
  )
}
