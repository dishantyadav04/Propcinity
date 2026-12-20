import { ImageResponse } from 'next/og'

// Next.js ImageResponse defaults to Node; explicitly set to nodejs to avoid
// the deprecated edge runtime warning.
export const runtime = 'nodejs'

export const alt = 'Propcinity: Find the Right Property'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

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

export default async function Image() {
  const displayText = 'Propcinity Choose the right property with verified facts.'
  const bodyText =
    'Match % scoring, MahaRERA verification, home loan math, and zero buyer brokerage across Pune.'

  const [bricolageBold, hankenMedium, hankenSemibold] = await Promise.all([
    loadGoogleFont('Bricolage Grotesque', 700, displayText),
    loadGoogleFont('Hanken Grotesk', 500, bodyText),
    loadGoogleFont('Hanken Grotesk', 600, 'Zero Brokerage MahaRERA Verified Match % Scoring'),
  ])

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
          fontFamily: 'Hanken Grotesk',
        }}
      >
        {/* Top brand bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg viewBox="0 0 24 24" width="44" height="44" fill="none">
            <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="#161513" strokeWidth="2" />
            <path d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5" stroke="#FF4500" strokeWidth="2.2" strokeLinecap="square" />
            <rect x="14.5" y="14.5" width="3" height="3" fill="#FF4500" />
          </svg>
          <span
            style={{
              fontFamily: 'Bricolage Grotesque',
              fontWeight: 700,
              fontSize: 34,
              color: '#161513',
              letterSpacing: '-0.02em',
            }}
          >
            Propcinity
          </span>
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
            Choose the right property with verified facts.
          </div>
          <div
            style={{
              fontFamily: 'Hanken Grotesk',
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
          {['Zero Brokerage', 'MahaRERA Verified', 'Match % Scoring'].map((item) => (
            <div
              key={item}
              style={{
                display: 'flex',
                fontFamily: 'Hanken Grotesk',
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
      fonts: [
        { name: 'Bricolage Grotesque', data: bricolageBold, weight: 700, style: 'normal' },
        { name: 'Hanken Grotesk', data: hankenMedium, weight: 500, style: 'normal' },
        { name: 'Hanken Grotesk', data: hankenSemibold, weight: 600, style: 'normal' },
      ],
    }
  )
}
