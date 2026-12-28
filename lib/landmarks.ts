import type { ManualNearbyLocation } from '@/types/project'
import type { NearbyCategory } from '@/lib/nearby-icons'
import type { LandmarkCreateInput, LandmarkRecord } from '@/lib/landmark-schema'
import { LANDMARK_CATEGORIES, landmarkCreateSchema } from '@/lib/landmark-schema'
import { formatDistance } from '@/lib/distance'
import { sameCity } from '@/lib/cities'
import { parseCsv } from '@/lib/csv-parse'

export const DEFAULT_MAX_PER_CATEGORY = 4
export const PREFILTER_PER_CATEGORY = 7
const OSRM_CHUNK_SIZE = 50
const OSRM_TIMEOUT_MS = 7000

/** Straight-line pre-filter radius in meters per category. */
export const CATEGORY_MAX_STRAIGHT_LINE_M: Record<NearbyCategory, number> = {
  it_park: 15_000,
  metro: 15_000,
  mall: 15_000,
  school: 5_000,
  hospital: 5_000,
  supermarket: 5_000,
  pharmacy: 5_000,
  park: 5_000,
  bank: 5_000,
  restaurant: 5_000,
  other: 5_000,
}

/** Max driving road distance in meters after OSRM routing. */
export const CATEGORY_MAX_ROAD_M: Record<NearbyCategory, number> = {
  it_park: 22_000,
  metro: 22_000,
  mall: 22_000,
  school: 8_000,
  hospital: 8_000,
  supermarket: 8_000,
  pharmacy: 8_000,
  park: 8_000,
  bank: 8_000,
  restaurant: 8_000,
  other: 8_000,
}

export interface OsrmLegResult {
  distanceMeters: number | null
  durationSeconds: number | null
}

export interface CalculateNearbyStats {
  candidateCount: number
  catalogCount: number
  osrmCount: number
  haversineCount: number
  osrmUsed: boolean
}

export interface CalculateNearbyResult {
  items: ManualNearbyLocation[]
  stats: CalculateNearbyStats
}

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  )
}

/** Great-circle straight-line distance in meters. */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

/**
 * Query OSRM Table API for driving distance & duration from one origin to many destinations.
 * Batches into chunks of 50 destinations per HTTP call so each project usually makes just 1 call.
 * Returns null entries on network error/timeout so caller safely falls back to Haversine.
 */
export async function fetchOsrmTable(
  origin: { lat: number; lng: number },
  destinations: { lat: number; lng: number }[],
  options?: {
    baseUrl?: string
    timeoutMs?: number
    fetchImpl?: typeof fetch
  },
): Promise<(OsrmLegResult | null)[]> {
  if (destinations.length === 0) return []

  const baseUrl = (
    options?.baseUrl ||
    process.env.OSRM_BASE_URL ||
    'https://router.project-osrm.org'
  ).replace(/\/+$/, '')
  const timeoutMs = options?.timeoutMs ?? OSRM_TIMEOUT_MS
  const fetchImpl = options?.fetchImpl ?? fetch

  const results: (OsrmLegResult | null)[] = new Array(destinations.length).fill(null)

  for (let start = 0; start < destinations.length; start += OSRM_CHUNK_SIZE) {
    const chunk = destinations.slice(start, start + OSRM_CHUNK_SIZE)
    const coordStr = [origin, ...chunk]
      .map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`)
      .join(';')
    const destIndices = chunk.map((_, idx) => idx + 1).join(';')
    const url = `${baseUrl}/table/v1/driving/${coordStr}?sources=0&destinations=${destIndices}&annotations=distance,duration`

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Propcinity/1.0',
        },
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!res.ok) continue
      const payload = (await res.json()) as {
        code?: string
        distances?: (number | null)[][]
        durations?: (number | null)[][]
      }
      if (payload.code !== 'Ok') continue
      const distRow = payload.distances?.[0]
      const durRow = payload.durations?.[0]
      if (!Array.isArray(distRow)) continue

      for (let i = 0; i < chunk.length; i++) {
        const d = distRow[i]
        const t = Array.isArray(durRow) ? durRow[i] : null
        results[start + i] = {
          distanceMeters: typeof d === 'number' && Number.isFinite(d) && d >= 0 ? Math.round(d) : null,
          durationSeconds: typeof t === 'number' && Number.isFinite(t) && t >= 0 ? Math.round(t) : null,
        }
      }
    } catch {
      // Network/timeout error: leave chunk entries as null so Haversine fallback handles them.
    } finally {
      clearTimeout(timer)
    }
  }

  return results
}

/**
 * Given a project's coordinates/city and the master landmarks catalog:
 * 1. Filters active landmarks in the same city within each category's straight-line radius.
 * 2. Keeps up to PREFILTER_PER_CATEGORY straight-line candidates per category.
 * 3. Computes driving distances in one OSRM Table batch call (falling back to Haversine).
 * 4. Ranks by actual distance and keeps the top `maxPerCategory` (default 4) per category.
 */
export async function calculateNearbyFromLandmarks(params: {
  lat: number
  lng: number
  city?: string | null
  landmarks: LandmarkRecord[]
  maxPerCategory?: number
  osrmFetcher?: typeof fetchOsrmTable
}): Promise<CalculateNearbyResult> {
  const { lat, lng, city, landmarks } = params
  const maxPerCategory = Math.max(1, Math.min(10, params.maxPerCategory ?? DEFAULT_MAX_PER_CATEGORY))
  const osrmFetcher = params.osrmFetcher ?? fetchOsrmTable

  if (!isValidCoordinate(lat, lng) || landmarks.length === 0) {
    return {
      items: [],
      stats: { candidateCount: 0, catalogCount: 0, osrmCount: 0, haversineCount: 0, osrmUsed: false },
    }
  }

  // 1. Filter by active, city, and straight-line radius; group by category.
  const byCategory = new Map<NearbyCategory, { landmark: LandmarkRecord; straightMeters: number }[]>()
  for (const lm of landmarks) {
    if (!lm.is_active) continue
    if (!isValidCoordinate(lm.lat, lm.lng)) continue
    if (city && city.trim() && !sameCity(lm.city, city)) continue

    const maxStraight = CATEGORY_MAX_STRAIGHT_LINE_M[lm.category] ?? 5_000
    const straightMeters = haversineMeters(lat, lng, lm.lat, lm.lng)
    if (straightMeters > maxStraight) continue

    const list = byCategory.get(lm.category) ?? []
    list.push({ landmark: lm, straightMeters })
    byCategory.set(lm.category, list)
  }

  // 2. Keep top PREFILTER_PER_CATEGORY straight-line candidates per category for OSRM batch lookup.
  const prefilterCount = Math.max(PREFILTER_PER_CATEGORY, maxPerCategory + 3)
  const candidates: { landmark: LandmarkRecord; straightMeters: number }[] = []
  for (const cat of LANDMARK_CATEGORIES) {
    const list = byCategory.get(cat)
    if (!list || list.length === 0) continue
    list.sort((a, b) => a.straightMeters - b.straightMeters)
    candidates.push(...list.slice(0, prefilterCount))
  }

  if (candidates.length === 0) {
    return {
      items: [],
      stats: { candidateCount: 0, catalogCount: 0, osrmCount: 0, haversineCount: 0, osrmUsed: false },
    }
  }

  // 3. Batch OSRM driving distances.
  const osrmResults = await osrmFetcher(
    { lat, lng },
    candidates.map((c) => ({ lat: c.landmark.lat, lng: c.landmark.lng })),
  )

  // 4. Score, filter by road cap, and keep top maxPerCategory per category.
  const groupedResolved = new Map<NearbyCategory, ManualNearbyLocation[]>()
  let anyOsrmSucceeded = false

  for (let i = 0; i < candidates.length; i++) {
    const { landmark, straightMeters } = candidates[i]
    const osrm = osrmResults[i]
    const hasOsrm = osrm !== null && osrm !== undefined && typeof osrm.distanceMeters === 'number'
    if (hasOsrm) anyOsrmSucceeded = true

    const distanceMeters = hasOsrm ? osrm.distanceMeters! : straightMeters
    const maxAllowed = hasOsrm
      ? (CATEGORY_MAX_ROAD_M[landmark.category] ?? 8_000)
      : (CATEGORY_MAX_STRAIGHT_LINE_M[landmark.category] ?? 5_000)

    if (distanceMeters > maxAllowed) continue

    const durationMinutes =
      hasOsrm && typeof osrm.durationSeconds === 'number'
        ? Math.max(1, Math.round(osrm.durationSeconds / 60))
        : undefined

    const entry: ManualNearbyLocation = {
      id: `lm-${landmark.id}`,
      landmarkId: landmark.id,
      name: landmark.name,
      category: landmark.category,
      distance: formatDistance(Math.max(10, distanceMeters)),
      distanceMeters: Math.max(10, distanceMeters),
      ...(durationMinutes !== undefined && { durationMinutes }),
      source: 'catalog',
      distanceMethod: hasOsrm ? 'osrm' : 'haversine',
      lat: landmark.lat,
      lng: landmark.lng,
    }

    const list = groupedResolved.get(landmark.category) ?? []
    list.push(entry)
    groupedResolved.set(landmark.category, list)
  }

  const items: ManualNearbyLocation[] = []
  let osrmCount = 0
  let haversineCount = 0

  for (const cat of LANDMARK_CATEGORIES) {
    const list = groupedResolved.get(cat)
    if (!list || list.length === 0) continue
    list.sort((a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity))
    const picked = list.slice(0, maxPerCategory)
    for (const item of picked) {
      if (item.distanceMethod === 'osrm') osrmCount++
      else haversineCount++
      items.push(item)
    }
  }

  return {
    items,
    stats: {
      candidateCount: candidates.length,
      catalogCount: items.length,
      osrmCount,
      haversineCount,
      osrmUsed: anyOsrmSucceeded,
    },
  }
}

function normalizeKey(name: string, category: string): string {
  return `${category.trim().toLowerCase()}::${name.trim().toLowerCase().replace(/\s+/g, ' ')}`
}

/**
 * Merge freshly calculated catalog landmarks with a project's existing nearbyLocations.
 * - Keeps all manual entries (including legacy entries without `source` and admin-edited catalog entries).
 * - Replaces old `'catalog'` entries with newly calculated ones.
 * - Prevents duplicates when a manual entry matches a catalog landmark by `landmarkId` or `(category, name)`.
 */
export function mergeNearbyLocations(
  existing: ManualNearbyLocation[] | undefined | null,
  computedCatalog: ManualNearbyLocation[],
): ManualNearbyLocation[] {
  const manualEntries = (existing ?? []).filter((item) => item.source !== 'catalog')

  const manualLandmarkIds = new Set<string>()
  const manualKeys = new Set<string>()
  for (const m of manualEntries) {
    if (m.landmarkId) manualLandmarkIds.add(m.landmarkId)
    manualKeys.add(normalizeKey(m.name, m.category))
  }

  const filteredCatalog = computedCatalog.filter((c) => {
    if (c.landmarkId && manualLandmarkIds.has(c.landmarkId)) return false
    if (manualKeys.has(normalizeKey(c.name, c.category))) return false
    return true
  })

  return [...manualEntries, ...filteredCatalog]
}

/**
 * Parse a pasted coordinate string or Google Maps URL into `{ lat, lng }`.
 * Supports:
 * - "18.5912, 73.7389" or "18.5912 73.7389"
 * - "https://www.google.com/maps/place/.../@18.5912,73.7389,17z"
 * - "https://maps.google.com/?q=18.5912,73.7389"
 * - "!3d18.5912!4d73.7389" (Google Maps embed / place pin)
 */
export function parseCoordinatesInput(raw: string): { lat: number; lng: number } | null {
  const input = raw.trim()
  if (!input) return null

  // 1. Exact Google Maps pin (!3dLAT!4dLNG) — most accurate pin in Google Maps URLs
  const pinMatch = input.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
  if (pinMatch) {
    const lat = parseFloat(pinMatch[1])
    const lng = parseFloat(pinMatch[2])
    if (isValidCoordinate(lat, lng)) return { lat, lng }
  }

  // 2. Google Maps viewport (@LAT,LNG)
  const atMatch = input.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
  if (atMatch) {
    const lat = parseFloat(atMatch[1])
    const lng = parseFloat(atMatch[2])
    if (isValidCoordinate(lat, lng)) return { lat, lng }
  }

  // 3. Query param (?q=LAT,LNG or &ll=LAT,LNG)
  const queryMatch = input.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
  if (queryMatch) {
    const lat = parseFloat(queryMatch[1])
    const lng = parseFloat(queryMatch[2])
    if (isValidCoordinate(lat, lng)) return { lat, lng }
  }

  // 4. Plain "lat, lng" or "lat lng"
  const pairMatch = input.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/)
  if (pairMatch) {
    const lat = parseFloat(pairMatch[1])
    const lng = parseFloat(pairMatch[2])
    if (isValidCoordinate(lat, lng)) return { lat, lng }
  }

  return null
}

export interface ParsedLandmarkCsv {
  rows: LandmarkCreateInput[]
  errors: { row: number; message: string }[]
}

const CATEGORY_ALIASES: Record<string, NearbyCategory> = {
  school: 'school',
  schools: 'school',
  college: 'school',
  university: 'school',
  hospital: 'hospital',
  hospitals: 'hospital',
  clinic: 'hospital',
  mall: 'mall',
  malls: 'mall',
  shopping: 'mall',
  supermarket: 'supermarket',
  grocery: 'supermarket',
  dmart: 'supermarket',
  metro: 'metro',
  transit: 'metro',
  station: 'metro',
  railway: 'metro',
  it_park: 'it_park',
  'it park': 'it_park',
  itpark: 'it_park',
  techpark: 'it_park',
  'tech park': 'it_park',
  park: 'park',
  garden: 'park',
  restaurant: 'restaurant',
  restaurants: 'restaurant',
  cafe: 'restaurant',
  bank: 'bank',
  atm: 'bank',
  pharmacy: 'pharmacy',
  medical: 'pharmacy',
  other: 'other',
  landmark: 'other',
}

/**
 * Parse a CSV of landmarks with header row: name,category,city,locality,lat,lng
 * (locality is optional).
 */
export function parseLandmarksCsv(csvText: string): ParsedLandmarkCsv {
  const matrix = parseCsv(csvText).filter((r) => r.some((cell) => cell.trim() !== ''))
  if (matrix.length < 2) {
    return { rows: [], errors: [{ row: 1, message: 'CSV must include a header row and at least one data row.' }] }
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'))
  const col = (names: string[]) => headers.findIndex((h) => names.includes(h))

  const nameIdx = col(['name', 'landmark', 'place', 'title'])
  const catIdx = col(['category', 'type'])
  const cityIdx = col(['city'])
  const localityIdx = col(['locality', 'area', 'sub_location'])
  const latIdx = col(['lat', 'latitude'])
  const lngIdx = col(['lng', 'lon', 'long', 'longitude'])

  if (nameIdx === -1 || catIdx === -1 || cityIdx === -1 || latIdx === -1 || lngIdx === -1) {
    return {
      rows: [],
      errors: [{ row: 1, message: 'Missing required columns. Expected headers: name, category, city, lat, lng (optional: locality).' }],
    }
  }

  const rows: LandmarkCreateInput[] = []
  const errors: { row: number; message: string }[] = []

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i]
    const rawCat = (r[catIdx] ?? '').trim().toLowerCase()
    const mappedCat = CATEGORY_ALIASES[rawCat] ?? rawCat

    const parsed = landmarkCreateSchema.safeParse({
      name: (r[nameIdx] ?? '').trim(),
      category: mappedCat,
      city: (r[cityIdx] ?? '').trim(),
      locality: localityIdx >= 0 ? (r[localityIdx] ?? '').trim() || null : null,
      lat: (r[latIdx] ?? '').trim(),
      lng: (r[lngIdx] ?? '').trim(),
      is_active: true,
    })

    if (!parsed.success) {
      errors.push({
        row: i + 1,
        message: parsed.error.issues.map((iss) => `${iss.path.join('.') || 'row'}: ${iss.message}`).join('; '),
      })
    } else {
      rows.push(parsed.data)
    }
  }

  return { rows, errors }
}
