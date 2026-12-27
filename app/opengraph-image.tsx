import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const runtime = 'nodejs'

export const alt = 'Propcinity: From shortlist to keys, with one advisor beside you'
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
  const displayText = 'From shortlist to keys, with one advisor beside you.'
  const bodyText =
    'Choose an apartment, arrange your home loan, book, and reach possession in Pune. Buyers pay ₹0.'

  const logoBase64 = readFileSync(join(process.cwd(), 'public', 'logo.png')).toString('base64')
  const logoDataUri = `data:image/png;base64,${logoBase64}`

  const [bricolageBold, hankenMedium, hankenSemibold] = await Promise.all([
    loadGoogleFont('Bricolage Grotesque', 700, displayText),
    loadGoogleFont('Hanken Grotesk', 500, bodyText),
    loadGoogleFont('Hanken Grotesk', 600, 'Buyers Pay Zero MahaRERA Checked One Dedicated Advisor'),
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
          {['Buyers Pay Zero', 'MahaRERA Checked', 'One Dedicated Advisor'].map((item) => (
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
