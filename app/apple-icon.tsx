import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: 180,
          height: 180,
          background: '#161513',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg viewBox="0 0 24 24" width="124" height="124" fill="none">
          <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="#FAF9F6" strokeWidth="1.9" />
          <path d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5" stroke="#FF4500" strokeWidth="2.2" strokeLinecap="square" />
          <rect x="14.5" y="14.5" width="3" height="3" fill="#FF4500" />
        </svg>
      </div>
    ),
    { ...size }
  )
}
