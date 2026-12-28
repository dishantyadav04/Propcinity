import { describe, it, expect, vi } from 'vitest'
import {
  calculateNearbyFromLandmarks,
  fetchOsrmTable,
  haversineMeters,
  mergeNearbyLocations,
  parseCoordinatesInput,
  parseLandmarksCsv,
} from '@/lib/landmarks'
import type { LandmarkRecord } from '@/lib/landmark-schema'
import type { ManualNearbyLocation } from '@/types/project'

function makeLandmark(overrides: Partial<LandmarkRecord> & { id: string; name: string; lat: number; lng: number }): LandmarkRecord {
  return {
    category: 'school',
    city: 'Pune',
    locality: 'Wakad',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

describe('haversineMeters', () => {
  it('returns 0 for identical points and reasonable distance for Pune landmarks', () => {
    expect(haversineMeters(18.5912, 73.7389, 18.5912, 73.7389)).toBe(0)
    // Hinjewadi Phase 1 to Wakad Chowk (~2.3 - 3.0 km straight line)
    const d = haversineMeters(18.5912, 73.7389, 18.5987, 73.7615)
    expect(d).toBeGreaterThan(2000)
    expect(d).toBeLessThan(3000)
  })
})

describe('fetchOsrmTable', () => {
  it('parses distances and durations from a single OSRM table response', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        code: 'Ok',
        distances: [[1450.4, 3200.8]],
        durations: [[210.2, 480.9]],
      }),
    }) as unknown as typeof fetch

    const res = await fetchOsrmTable(
      { lat: 18.59, lng: 73.74 },
      [
        { lat: 18.595, lng: 73.75 },
        { lat: 18.60, lng: 73.76 },
      ],
      { fetchImpl: mockFetch },
    )

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(res).toEqual([
      { distanceMeters: 1450, durationSeconds: 210 },
      { distanceMeters: 3201, durationSeconds: 481 },
    ])
  })

  it('returns null entries on network error so caller falls back to Haversine', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('network down')) as unknown as typeof fetch
    const res = await fetchOsrmTable(
      { lat: 18.59, lng: 73.74 },
      [{ lat: 18.595, lng: 73.75 }],
      { fetchImpl: mockFetch },
    )
    expect(res).toEqual([null])
  })
})

describe('calculateNearbyFromLandmarks', () => {
  const origin = { lat: 18.5912, lng: 73.7389 }

  it('picks top 4 closest per category using OSRM driving distances and filters other cities & inactive rows', async () => {
    const landmarks: LandmarkRecord[] = [
      // 6 schools within 5 km in Pune
      makeLandmark({ id: 's1', name: 'School 1', lat: 18.592, lng: 73.740 }),
      makeLandmark({ id: 's2', name: 'School 2', lat: 18.593, lng: 73.742 }),
      makeLandmark({ id: 's3', name: 'School 3', lat: 18.594, lng: 73.744 }),
      makeLandmark({ id: 's4', name: 'School 4', lat: 18.596, lng: 73.746 }),
      makeLandmark({ id: 's5', name: 'School 5', lat: 18.598, lng: 73.748 }),
      makeLandmark({ id: 's6', name: 'School 6', lat: 18.600, lng: 73.750 }),
      // Inactive school (ignored)
      makeLandmark({ id: 's-off', name: 'Inactive School', lat: 18.5913, lng: 73.739, is_active: false }),
      // Different city (ignored)
      makeLandmark({ id: 's-mum', name: 'Mumbai School', city: 'Mumbai', lat: 18.5913, lng: 73.739 }),
      // IT Park ~10 km away (allowed because it_park cap is 15 km straight-line / 22 km road)
      makeLandmark({ id: 'it1', name: 'Baner Tech Park', category: 'it_park', lat: 18.56, lng: 73.79 }),
    ]

    const fakeOsrm = vi.fn().mockImplementation(async (_orig, dests: { lat: number; lng: number }[]) =>
      dests.map((_, idx) => ({
        // Make School 5 closer by road than School 1 to verify OSRM re-ranking
        distanceMeters: idx === 4 ? 650 : 1000 + idx * 500,
        durationSeconds: 180 + idx * 60,
      })),
    )

    const { items, stats } = await calculateNearbyFromLandmarks({
      ...origin,
      city: 'Pune',
      landmarks,
      maxPerCategory: 4,
      osrmFetcher: fakeOsrm,
    })

    const schools = items.filter((i) => i.category === 'school')
    const itParks = items.filter((i) => i.category === 'it_park')

    expect(schools).toHaveLength(4)
    expect(schools[0].name).toBe('School 5')
    expect(schools[0].distance).toBe('650 m')
    expect(schools[0].distanceMethod).toBe('osrm')
    expect(schools[0].durationMinutes).toBe(7)
    expect(itParks).toHaveLength(1)
    expect(stats.osrmUsed).toBe(true)
    expect(stats.osrmCount).toBe(5)
    expect(stats.haversineCount).toBe(0)
  })

  it('gracefully falls back to Haversine when OSRM fails', async () => {
    const landmarks: LandmarkRecord[] = [
      makeLandmark({ id: 'h1', name: 'Jupiter Hospital', category: 'hospital', lat: 18.595, lng: 73.75 }),
    ]

    const failingOsrm = vi.fn().mockResolvedValue([null])

    const { items, stats } = await calculateNearbyFromLandmarks({
      ...origin,
      city: 'Pune',
      landmarks,
      osrmFetcher: failingOsrm,
    })

    expect(items).toHaveLength(1)
    expect(items[0].distanceMethod).toBe('haversine')
    expect(items[0].durationMinutes).toBeUndefined()
    expect(stats.osrmUsed).toBe(false)
    expect(stats.haversineCount).toBe(1)
  })
})

describe('mergeNearbyLocations', () => {
  it('preserves manual entries and overrides matching catalog landmarks without duplicating', () => {
    const existing: ManualNearbyLocation[] = [
      { id: 'legacy-1', name: 'Proposed DP Road', category: 'other', distance: '150 m' },
      { id: 'lm-h1', landmarkId: 'h1', name: 'Jupiter Hospital', category: 'hospital', distance: '1.1 km', source: 'manual' },
      { id: 'lm-old', landmarkId: 'old-id', name: 'Old Auto Place', category: 'mall', distance: '2 km', source: 'catalog' },
    ]

    const computed: ManualNearbyLocation[] = [
      { id: 'lm-h1', landmarkId: 'h1', name: 'Jupiter Hospital', category: 'hospital', distance: '1.8 km', source: 'catalog' },
      { id: 'lm-m1', landmarkId: 'm1', name: 'Phoenix Mall', category: 'mall', distance: '2.4 km', source: 'catalog' },
    ]

    const merged = mergeNearbyLocations(existing, computed)
    expect(merged.map((m) => m.name)).toEqual(['Proposed DP Road', 'Jupiter Hospital', 'Phoenix Mall'])
    // Manual override distance wins over catalog distance
    expect(merged.find((m) => m.name === 'Jupiter Hospital')?.distance).toBe('1.1 km')
    // Old auto entry was replaced
    expect(merged.some((m) => m.name === 'Old Auto Place')).toBe(false)
  })
})

describe('parseCoordinatesInput', () => {
  it('parses plain lat,lng and Google Maps URLs', () => {
    expect(parseCoordinatesInput('18.5912, 73.7389')).toEqual({ lat: 18.5912, lng: 73.7389 })
    expect(
      parseCoordinatesInput('https://www.google.com/maps/place/Test/@18.5912,73.7389,17z/data=!3m1!4b1!4m5!3m4!1s0x0:0x0!8m2!3d18.5925!4d73.7399'),
    ).toEqual({ lat: 18.5925, lng: 73.7399 })
    expect(parseCoordinatesInput('https://maps.google.com/?q=18.5204,73.8567')).toEqual({
      lat: 18.5204,
      lng: 73.8567,
    })
    expect(parseCoordinatesInput('not coordinates')).toBeNull()
  })
})

describe('parseLandmarksCsv', () => {
  it('parses valid rows and reports row-level errors', () => {
    const csv = [
      'name,category,city,locality,lat,lng',
      'Phoenix Mall of the Millennium,mall,Pune,Wakad,18.5998,73.7574',
      'Hinjewadi Phase 1,IT Park,Pune,Hinjewadi,18.5913,73.7389',
      'Bad Row,school,Pune,Baner,999,73.7',
    ].join('\n')

    const parsed = parseLandmarksCsv(csv)
    expect(parsed.rows).toHaveLength(2)
    expect(parsed.rows[1].category).toBe('it_park')
    expect(parsed.errors).toHaveLength(1)
    expect(parsed.errors[0].row).toBe(4)
  })
})
