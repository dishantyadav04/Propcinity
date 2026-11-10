import { describe, expect, it } from 'vitest'
import { fillDailyViews, isBotUserAgent, utcDayKey } from '@/lib/project-view'

describe('isBotUserAgent', () => {
  it('treats missing agents and known crawlers as bots', () => {
    expect(isBotUserAgent(null)).toBe(true)
    expect(isBotUserAgent('')).toBe(true)
    expect(isBotUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true)
    expect(isBotUserAgent('facebookexternalhit/1.1')).toBe(true)
    expect(isBotUserAgent('HeadlessChrome/120')).toBe(true)
  })

  it('lets real browsers through', () => {
    expect(isBotUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122 Safari/537.36')).toBe(false)
    expect(isBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1')).toBe(false)
  })
})

describe('utcDayKey', () => {
  it('uses the UTC calendar day', () => {
    expect(utcDayKey(new Date('2026-11-10T23:30:00.000Z'))).toBe('2026-11-10')
    expect(utcDayKey(new Date('2026-11-11T00:30:00.000+05:30'))).toBe('2026-11-10')
  })
})

describe('fillDailyViews', () => {
  it('fills missing days with zero and keeps the range ordered', () => {
    const now = new Date('2026-11-10T12:00:00.000Z')
    const series = fillDailyViews(
      [
        { day: '2026-11-10', views: 4 },
        { day: '2026-11-08', views: 2 },
      ],
      3,
      now,
    )

    expect(series).toEqual([
      { day: '2026-11-08', views: 2 },
      { day: '2026-11-09', views: 0 },
      { day: '2026-11-10', views: 4 },
    ])
  })

  it('ignores rows outside the window and clamps negative counts', () => {
    const now = new Date('2026-11-10T12:00:00.000Z')
    const series = fillDailyViews(
      [
        { day: '2026-10-01', views: 99 },
        { day: '2026-11-10', views: -3 },
      ],
      1,
      now,
    )

    expect(series).toEqual([{ day: '2026-11-10', views: 0 }])
  })
})
