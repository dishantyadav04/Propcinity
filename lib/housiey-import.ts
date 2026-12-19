import { z } from 'zod'
import { slugify } from '@/lib/utils'
import { projectSchema } from '@/lib/project-schema'

const RERA_ID_RE = /\b(P\d{11}|P[RCMP]\d{13})\b/gi

const HousieyUnitInputSchema = z.object({
  type: z.string().trim().optional(),
  area: z.union([z.number(), z.string()]).optional(),
  price: z.union([z.number(), z.string()]).optional(),
  priceIsPlus: z.boolean().optional(),
  floorPlan: z.string().trim().optional(),
  parking: z.union([z.number(), z.string()]).optional(),
  facing: z.array(z.string()).optional(),
  highlights: z.array(z.string()).optional(),
})

const HousieyNearbyInputSchema = z.object({
  name: z.string().trim(),
  category: z.string().trim().optional(),
  distance: z.string().trim().optional(),
})

const HousieyVideoInputSchema = z.object({
  label: z.string().trim().optional(),
  youtubeUrl: z.string().trim(),
})

export const HousieyCaptureSchema = z.object({
  sourceUrl: z.string().url(),
  capturedAt: z.string().optional(),
  title: z.string().optional(),
  metaDescription: z.string().optional(),
  nextData: z.unknown().optional(),
  jsonLd: z.array(z.unknown()).optional().default([]),
  apiPayloads: z.record(z.string(), z.unknown()).optional().default({}),
  dom: z
    .object({
      name: z.string().optional(),
      builderName: z.string().optional(),
      location: z.string().optional(),
      city: z.string().optional(),
      tagline: z.string().optional(),
      description: z.string().optional(),
      lat: z.number().optional().nullable(),
      lng: z.number().optional().nullable(),
      reraIds: z.array(z.string()).optional().default([]),
      possessionDate: z.string().optional(),
      constructionStatus: z.string().optional(),
      landParcelAcres: z.union([z.number(), z.string()]).optional(),
      totalTowers: z.union([z.number(), z.string()]).optional(),
      floorsPerTower: z.string().optional(),
      amenities: z.array(z.string()).optional().default([]),
      internalAmenities: z.array(z.string()).optional().default([]),
      externalAmenities: z.array(z.string()).optional().default([]),
      pros: z.array(z.string()).optional().default([]),
      cons: z.array(z.string()).optional().default([]),
      bankApprovals: z.array(z.string()).optional().default([]),
      nearbyLocations: z.array(HousieyNearbyInputSchema).optional().default([]),
      galleryImages: z.array(z.string()).optional().default([]),
      masterPlanImages: z.array(z.string()).optional().default([]),
      floorPlanImages: z.array(z.string()).optional().default([]),
      videos: z.array(HousieyVideoInputSchema).optional().default([]),
      brochureUrl: z.string().optional(),
      unitConfigs: z.array(HousieyUnitInputSchema).optional().default([]),
      textLines: z.array(z.string()).optional().default([]),
    })
    .default({}),
})

export type HousieyCapture = z.infer<typeof HousieyCaptureSchema>

export interface NormalizedUnitDraft {
  type: string
  area: number
  price: number
  price_is_plus: boolean
  facing: string[]
  images: string[]
  highlights: string[]
  parking?: number
  min_downpayment?: number
  floor_plan?: string
}

export interface HousieyNormalizedResult {
  payload: z.infer<typeof projectSchema>
  sourceUrl: string
  imageUrls: string[]
  stats: {
    unitConfigsCount: number
    galleryCount: number
    masterPlansCount: number
    floorPlansCount: number
    amenitiesCount: number
    reraCount: number
  }
}

function cleanStr(val: unknown): string {
  return String(val ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeBhkType(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw <= 10) {
    return `${raw}BHK`
  }
  const s = cleanStr(raw)
  if (!s) return ''
  const bhk = s.match(/(\d+(?:\.\d+)?)\s*(?:bhk|rk)/i)
  if (bhk) {
    const suffix = /rk/i.test(bhk[0]) ? 'RK' : 'BHK'
    return `${bhk[1]}${suffix}`
  }
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(s)
    if (n > 0 && n <= 10) return `${n}BHK`
  }
  const kind = s.match(/\b(studio|duplex|penthouse|villa|row\s*house|plot|shop|office)\b/i)
  if (kind) return kind[1].replace(/\s+/g, ' ')
  return s.slice(0, 32)
}

export function parseAreaSqft(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw)
  }
  const s = cleanStr(raw).replace(/,/g, '')
  if (!s) return 0
  const sqm = s.match(/(\d+(?:\.\d+)?)\s*(?:sq\.?\s*m|sqm)/i)
  if (sqm) {
    return Math.round(Number(sqm[1]) * 10.7639)
  }
  const num = s.match(/(\d+(?:\.\d+)?)/)
  if (!num) return 0
  const val = Number(num[1])
  return Number.isFinite(val) && val >= 50 && val <= 50_000 ? Math.round(val) : 0
}

/**
 * Parses Indian real-estate prices like "₹ 1.25 Cr*", "85.5 Lakhs onwards",
 * "₹ 92 L - 1.1 Cr", or raw INR integers ("12500000").
 */
export function parseIndianPriceToInr(raw: unknown): { amount: number; isPlus: boolean } | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 100_000) {
    return { amount: Math.round(raw), isPlus: false }
  }
  const s = cleanStr(raw)
  if (!s || /on\s*request|call|tba|tbd|price/i.test(s.replace(/price\s*:/i, ''))) {
    // Still allow strings like "Price: ₹ 1.2 Cr" if a number follows
    if (!/\d/.test(s)) return null
  }
  const isPlus = /\+|onwards|starting|from|\*|\-/i.test(s)
  const cleaned = s.replace(/[₹,]/g, '').replace(/\bRs\.?\s*/gi, '')

  // Match left-to-right so ranges like "₹ 92 L - 1.1 Cr" always pick the lower starting price.
  const unitMatch = cleaned.match(
    /(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs)\b/i,
  )
  if (unitMatch) {
    const unit = unitMatch[2].toLowerCase()
    const multiplier = unit.startsWith('cr') ? 10_000_000 : 100_000
    const val = Math.round(Number(unitMatch[1]) * multiplier)
    return val >= 100_000 ? { amount: val, isPlus } : null
  }

  const rawNum = cleaned.match(/(\d{6,10})/)
  if (rawNum) {
    const val = Math.round(Number(rawNum[1]))
    return val >= 100_000 ? { amount: val, isPlus } : null
  }

  return null
}

const MONTHS: Record<string, { month: string; lastDay: string }> = {
  jan: { month: '01', lastDay: '31' },
  feb: { month: '02', lastDay: '28' },
  mar: { month: '03', lastDay: '31' },
  apr: { month: '04', lastDay: '30' },
  may: { month: '05', lastDay: '31' },
  jun: { month: '06', lastDay: '30' },
  jul: { month: '07', lastDay: '31' },
  aug: { month: '08', lastDay: '31' },
  sep: { month: '09', lastDay: '30' },
  oct: { month: '10', lastDay: '31' },
  nov: { month: '11', lastDay: '30' },
  dec: { month: '12', lastDay: '31' },
}

export function parsePossessionDateToIso(raw: unknown): string | null {
  const s = cleanStr(raw)
  if (!s) return null

  const iso = s.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/)
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  }

  const dmy = s.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/)
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  }

  const monYr = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,'-]*(\d{2,4})\b/i)
  if (monYr) {
    const info = MONTHS[monYr[1].toLowerCase().slice(0, 3)]
    const year = monYr[2].length === 2 ? `20${monYr[2]}` : monYr[2]
    if (info && Number(year) >= 2015 && Number(year) <= 2045) {
      return `${year}-${info.month}-${info.lastDay}`
    }
  }

  const qtr = s.match(/\bQ([1-4])\s*(\d{4})\b/i)
  if (qtr) {
    const map: Record<string, string> = { '1': '03-31', '2': '06-30', '3': '09-30', '4': '12-31' }
    return `${qtr[2]}-${map[qtr[1]]}`
  }

  const yrOnly = s.match(/\b(20[2-4]\d)\b/)
  if (yrOnly) {
    return `${yrOnly[1]}-12-31`
  }

  return null
}

function mapConstructionStatus(
  raw: unknown,
): 'pre_launch' | 'new_launch' | 'under_construction' | 'ready_to_move' {
  const s = cleanStr(raw).toLowerCase()
  if (/ready|completed|rtmi|immediate/.test(s)) return 'ready_to_move'
  if (/pre[\s-]*launch|upcoming|eo[i]/i.test(s)) return 'pre_launch'
  if (/new[\s-]*launch|just[\s-]*launched/.test(s)) return 'new_launch'
  return 'under_construction'
}

function mapNearbyCategory(raw: unknown): string {
  const s = cleanStr(raw).toLowerCase()
  if (/school|college|univ|educat/.test(s)) return 'school'
  if (/hospit|clinic|health|medic/.test(s)) return 'hospital'
  if (/mall|shop|retail/.test(s)) return 'mall'
  if (/market|grocer|dmart/.test(s)) return 'supermarket'
  if (/metro|station|rail|airport|transit|highway|expressway/.test(s)) return 'metro'
  if (/it\s*park|tech|business|infotech|midc|se[z]/.test(s)) return 'it_park'
  if (/park|garden/.test(s)) return 'park'
  if (/restaur|cafe|hotel|dining/.test(s)) return 'restaurant'
  if (/bank|atm/.test(s)) return 'bank'
  if (/pharm|chemist/.test(s)) return 'pharmacy'
  return 'other'
}

export function isSafePublicImageUrl(raw: unknown): string | null {
  const s = cleanStr(raw)
  if (!s) return null
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    const host = u.hostname.toLowerCase()
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null
    }
    if (/\.(svg|ico)(\?|$)/i.test(u.pathname)) return null
    if (/logo|icon|avatar|whatsapp|facebook|instagram|twitter|youtube|sprite|badge|favicon/i.test(u.pathname)) {
      return null
    }
    return u.toString()
  } catch {
    return null
  }
}

function dedupeStrings(items: string[], max = 60): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of items) {
    const cleaned = cleanStr(item)
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(cleaned)
    if (out.length >= max) break
  }
  return out
}

function dedupeUrls(items: unknown[], max: number): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of items) {
    const valid = isSafePublicImageUrl(item)
    if (!valid || seen.has(valid)) continue
    seen.add(valid)
    out.push(valid)
    if (out.length >= max) break
  }
  return out
}

interface JsonHarvest {
  name?: string
  builderName?: string
  location?: string
  city?: string
  description?: string
  lat?: number
  lng?: number
  possessionDate?: string
  constructionStatus?: string
  landParcelAcres?: number
  totalTowers?: number
  floorsPerTower?: string
  reraIds: string[]
  amenities: string[]
  galleryImages: string[]
  masterPlanImages: string[]
  floorPlanImages: string[]
  unitConfigs: z.infer<typeof HousieyUnitInputSchema>[]
}

function harvestStructuredJson(roots: unknown[]): JsonHarvest {
  const out: JsonHarvest = {
    reraIds: [],
    amenities: [],
    galleryImages: [],
    masterPlanImages: [],
    floorPlanImages: [],
    unitConfigs: [],
  }

  const visited = new Set<unknown>()
  let nodes = 0

  const walk = (node: unknown, depth: number) => {
    if (!node || depth > 14 || nodes > 12000) return
    if (typeof node !== 'object') return
    if (visited.has(node)) return
    visited.add(node)
    nodes += 1

    if (Array.isArray(node)) {
      for (const item of node.slice(0, 150)) walk(item, depth + 1)
      return
    }

    const obj = node as Record<string, unknown>

    // Pick top-level project identity fields if found
    if (!out.name && typeof obj.projectName === 'string' && obj.projectName.trim()) {
      out.name = obj.projectName.trim()
    }
    if (!out.name && typeof obj.project_name === 'string' && obj.project_name.trim()) {
      out.name = obj.project_name.trim()
    }
    if (!out.builderName) {
      const b = obj.developerName ?? obj.builderName ?? obj.builder_name ?? obj.developer_name
      if (typeof b === 'string' && b.trim()) out.builderName = b.trim()
    }
    if (!out.location) {
      const loc = obj.locality ?? obj.locationName ?? obj.microMarket ?? obj.sub_locality
      if (typeof loc === 'string' && loc.trim()) out.location = loc.trim()
    }
    if (!out.city) {
      const c = obj.city ?? obj.cityName ?? obj.city_name
      if (typeof c === 'string' && c.trim()) out.city = c.trim()
    }
    if (!out.description) {
      const desc = obj.projectDescription ?? obj.aboutProject ?? obj.overview
      if (typeof desc === 'string' && desc.trim().length > 40) out.description = desc.trim()
    }
    if (out.lat == null && typeof obj.latitude === 'number' && obj.latitude > 8 && obj.latitude < 37) {
      out.lat = obj.latitude
    }
    if (out.lng == null && typeof obj.longitude === 'number' && obj.longitude > 68 && obj.longitude < 97) {
      out.lng = obj.longitude
    }
    if (!out.possessionDate) {
      const p = obj.possessionDate ?? obj.possession_date ?? obj.completionDate
      if (typeof p === 'string' && p.trim()) out.possessionDate = p.trim()
    }
    if (!out.constructionStatus) {
      const st = obj.constructionStatus ?? obj.possessionStatus ?? obj.projectStatus
      if (typeof st === 'string' && st.trim()) out.constructionStatus = st.trim()
    }

    // Harvest unit configuration objects (supports both string & numeric BHK/bedroom fields)
    const rawBhkCandidate =
      obj.bhk ??
      obj.bhk_type ??
      obj.bhkType ??
      obj.bedrooms ??
      obj.bedroom ??
      obj.configuration ??
      obj.unitType ??
      obj.unit_type ??
      obj.configType ??
      obj.typology ??
      obj.property_type ??
      (typeof obj.title === 'string' && /\b\d+(?:\.\d+)?\s*(?:bhk|rk)\b/i.test(obj.title)
        ? obj.title
        : undefined) ??
      (typeof obj.name === 'string' && /\b\d+(?:\.\d+)?\s*(?:bhk|rk)\b/i.test(obj.name)
        ? obj.name
        : undefined) ??
      (typeof obj.label === 'string' && /\b\d+(?:\.\d+)?\s*(?:bhk|rk)\b/i.test(obj.label)
        ? obj.label
        : undefined)

    const hasBhk =
      (typeof rawBhkCandidate === 'string' && rawBhkCandidate.trim().length > 0) ||
      (typeof rawBhkCandidate === 'number' && Number.isFinite(rawBhkCandidate) && rawBhkCandidate > 0 && rawBhkCandidate <= 10)

    const rawAreaCandidate =
      obj.carpetArea ??
      obj.carpet_area ??
      obj.min_carpet_area ??
      obj.minCarpetArea ??
      obj.max_carpet_area ??
      obj.carpet ??
      obj.area ??
      obj.sqft ??
      obj.sq_ft ??
      obj.size ??
      obj.saleable_area ??
      obj.builtup_area

    const rawPriceCandidate =
      obj.price ??
      obj.minPrice ??
      obj.min_price ??
      obj.startingPrice ??
      obj.starting_price ??
      obj.allInclusivePrice ??
      obj.all_inclusive_price ??
      obj.total_price ??
      obj.base_price ??
      obj.agreement_value ??
      obj.cost

    if (hasBhk && (rawAreaCandidate != null || rawPriceCandidate != null)) {
      const floorPlanRaw =
        obj.floorPlan ??
        obj.floor_plan ??
        obj.floorPlanImage ??
        obj.floor_plan_image ??
        obj.floorPlanUrl ??
        obj.unitPlanImage ??
        obj.plan_image ??
        obj.plan_url ??
        obj.layout_image ??
        obj.imageUrl ??
        obj.image_url ??
        obj.image
      out.unitConfigs.push({
        type: normalizeBhkType(rawBhkCandidate),
        area: rawAreaCandidate as number | string | undefined,
        price: rawPriceCandidate as number | string | undefined,
        floorPlan: typeof floorPlanRaw === 'string' ? floorPlanRaw : undefined,
      })
    }

    // Harvest RERA numbers, images, amenities
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') {
        if (/rera/i.test(k)) {
          const matches = v.match(RERA_ID_RE)
          if (matches) out.reraIds.push(...matches.map((m) => m.toUpperCase()))
        }
        if (/master.*plan|site.*plan/i.test(k) && /^https?:\/\//i.test(v)) {
          out.masterPlanImages.push(v)
        } else if (/floor.*plan|unit.*plan/i.test(k) && /^https?:\/\//i.test(v)) {
          out.floorPlanImages.push(v)
        } else if (/image|photo|banner|gallery/i.test(k) && /^https?:\/\//i.test(v)) {
          out.galleryImages.push(v)
        }
      } else if (Array.isArray(v) && /amenit|facilit|feature/i.test(k)) {
        for (const a of v) {
          if (typeof a === 'string') {
            out.amenities.push(a)
          } else if (a && typeof a === 'object') {
            const ao = a as Record<string, unknown>
            const label =
              ao.name ?? ao.title ?? ao.label ?? ao.amenity_name ?? ao.amenityName ?? ao.facility_name
            if (typeof label === 'string' && label.trim()) {
              out.amenities.push(label.trim())
            }
          }
        }
      } else if (v && typeof v === 'object') {
        walk(v, depth + 1)
      }
    }
  }

  for (const root of roots) walk(root, 0)
  return out
}

function cleanProjectName(raw: string): string {
  return cleanStr(raw)
    .replace(/\s*[|\-–—]\s*(?:Housiey|Price|Floor Plan|Review|Brochure).*$/i, '')
    .replace(/\s+in\s+[A-Za-z\s]+,\s*(?:Pune|Mumbai|Thane|Navi Mumbai|Bangalore|Bengaluru).*$/i, '')
    .trim()
}

export function normalizeHousieyCapture(capture: HousieyCapture): HousieyNormalizedResult {
  const dom = capture.dom
  const harvested = harvestStructuredJson([
    capture.nextData,
    ...capture.jsonLd,
    ...Object.values(capture.apiPayloads),
  ])

  const rawName =
    cleanProjectName(dom.name || harvested.name || capture.title || '') ||
    cleanProjectName(new URL(capture.sourceUrl).pathname.split('/').filter(Boolean).pop() || '') ||
    'Imported Project'

  const slugBase = slugify(rawName) || `project-${Date.now()}`

  const builderName = cleanStr(dom.builderName || harvested.builderName || '')
  const city = cleanStr(dom.city || harvested.city || 'Pune')
  const location = cleanStr(dom.location || harvested.location || '')
  const tagline = cleanStr(dom.tagline || capture.metaDescription || '').slice(0, 220)
  const description = cleanStr(dom.description || harvested.description || capture.metaDescription || '')

  // RERA IDs from DOM, JSON, and page text
  const allReraCandidates = new Set<string>()
  for (const id of [...dom.reraIds, ...harvested.reraIds]) {
    const matches = id.match(RERA_ID_RE)
    if (matches) matches.forEach((m) => allReraCandidates.add(m.toUpperCase()))
  }
  for (const line of dom.textLines) {
    const matches = line.match(RERA_ID_RE)
    if (matches) matches.forEach((m) => allReraCandidates.add(m.toUpperCase()))
  }
  const reraIds = Array.from(allReraCandidates)
  const reraRegistrations = reraIds.map((reraId, idx) => ({
    id: `housiey-rera-${idx + 1}`,
    reraId,
    reraLink: 'https://www.maharera.maharashtra.gov.in/projects-search-result',
    description: reraIds.length > 1 ? `Registration ${idx + 1}` : undefined,
  }))

  // Specs
  const parseFloatSafe = (v: unknown): number | null => {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v
    const m = cleanStr(v).match(/(\d+(?:\.\d+)?)/)
    if (!m) return null
    const n = Number(m[1])
    return Number.isFinite(n) && n > 0 ? n : null
  }
  const parseIntSafe = (v: unknown): number | null => {
    const n = parseFloatSafe(v)
    return n !== null ? Math.round(n) : null
  }

  const landParcelAcres = parseFloatSafe(dom.landParcelAcres ?? harvested.landParcelAcres)
  const totalTowers = parseIntSafe(dom.totalTowers ?? harvested.totalTowers)
  const floorsPerTower = cleanStr(dom.floorsPerTower || harvested.floorsPerTower || '') || null

  const possessionDate =
    parsePossessionDateToIso(dom.possessionDate) ||
    parsePossessionDateToIso(harvested.possessionDate) ||
    null

  const constructionStatus = mapConstructionStatus(
    dom.constructionStatus || harvested.constructionStatus || '',
  )

  // Unit configs (merge DOM + harvested JSON + textLines sliding-window fallback, deduplicate by type+area+price)
  const unitSeen = new Set<string>()
  const unitConfigs: NormalizedUnitDraft[] = []

  // Sliding-window fallback over visible textLines catches configs regardless of DOM markup
  const textWindowUnits: z.infer<typeof HousieyUnitInputSchema>[] = []
  const bhkLineRe = /\b(\d+(?:\.\d+)?\s*(?:BHK|RK)|Studio|Duplex|Penthouse|Villa)\b/i
  const areaLineRe =
    /\b((?:\d{1,2},\d{3}|\d{3,5})(?:\.\d+)?)\s*(?:sq\.?\s*ft\.?|sqft|sft|sq\.?\s*m\.?|sqm)\b/i
  const priceLineRe =
    /(?:₹|Rs\.?)\s*\d+(?:\.\d+)?\s*(?:Cr|Crore|Crores|L|Lac|Lacs|Lakh|Lakhs)\b(?:\s*(?:\+|onwards|\*))?|\b\d+(?:\.\d+)?\s*(?:Cr|Crore|Crores|L|Lac|Lacs|Lakh|Lakhs)\b(?:\s*(?:\+|onwards|\*))?/i

  let activeBhk = ''
  for (let i = 0; i < dom.textLines.length; i += 1) {
    const line = dom.textLines[i]
    const bhkMatch = line.match(bhkLineRe)
    if (bhkMatch && line.length <= 45) {
      activeBhk = bhkMatch[1]
    }
    const areaMatch = line.match(areaLineRe)
    if (areaMatch && activeBhk) {
      const nearby = dom.textLines.slice(Math.max(0, i - 2), i + 4).join(' ')
      const priceMatch = nearby.match(priceLineRe)
      textWindowUnits.push({
        type: activeBhk,
        area: areaMatch[0],
        price: priceMatch?.[0],
      })
    }
  }

  const rawUnits = [...dom.unitConfigs, ...harvested.unitConfigs, ...textWindowUnits]

  for (const u of rawUnits) {
    const type = normalizeBhkType(u.type)
    const area = parseAreaSqft(u.area)
    const priceInfo = parseIndianPriceToInr(u.price)
    if (!type || area <= 0) continue

    const amount = priceInfo?.amount ?? 0
    const key = `${type.toLowerCase()}|${area}|${amount}`
    if (unitSeen.has(key)) continue
    unitSeen.add(key)

    const floorPlan = isSafePublicImageUrl(u.floorPlan) ?? undefined
    const parking = parseIntSafe(u.parking) ?? undefined

    unitConfigs.push({
      type,
      area,
      price: amount,
      price_is_plus: Boolean(u.priceIsPlus || priceInfo?.isPlus),
      facing: dedupeStrings(u.facing ?? [], 6),
      images: [],
      highlights: dedupeStrings(u.highlights ?? [], 8),
      parking,
      floor_plan: floorPlan,
    })
  }

  // If we have both a price=0 duplicate and a priced row for the same (type, area), drop the price=0 duplicate.
  const pricedKeys = new Set(
    unitConfigs.filter((u) => u.price > 0).map((u) => `${u.type.toLowerCase()}|${u.area}`),
  )
  const dedupedUnitConfigs = unitConfigs.filter(
    (u) => u.price > 0 || !pricedKeys.has(`${u.type.toLowerCase()}|${u.area}`),
  )

  // Media arrays (capped cleanly so R2 mirroring is fast)
  const masterPlanImages = dedupeUrls(
    [...dom.masterPlanImages, ...harvested.masterPlanImages],
    6,
  )
  const unitFloorPlanSet = new Set(
    dedupedUnitConfigs.map((u) => u.floor_plan).filter((u): u is string => Boolean(u)),
  )
  const floorPlanImages = dedupeUrls(
    [...dom.floorPlanImages, ...harvested.floorPlanImages, ...unitFloorPlanSet],
    15,
  )
  const planSet = new Set([...masterPlanImages, ...floorPlanImages])
  const galleryImages = dedupeUrls(
    [...dom.galleryImages, ...harvested.galleryImages],
    15,
  ).filter((u) => !planSet.has(u))

  // Amenities, pros/cons, banks, nearby, videos
  const amenities = dedupeStrings([...dom.amenities, ...harvested.amenities], 50)
  const internalAmenities = dedupeStrings(dom.internalAmenities, 30)
  const externalAmenities = dedupeStrings(dom.externalAmenities, 30)
  const pros = dedupeStrings(dom.pros, 10)
  const cons = dedupeStrings(dom.cons, 10)
  const bankApprovals = dedupeStrings(dom.bankApprovals, 15).map((bankName) => ({ bankName }))

  const nearbySeen = new Set<string>()
  const nearbyLocations = dom.nearbyLocations
    .map((n, idx) => {
      const name = cleanStr(n.name)
      const distance = cleanStr(n.distance || '')
      if (!name || nearbySeen.has(name.toLowerCase())) return null
      nearbySeen.add(name.toLowerCase())
      return {
        id: `housiey-nearby-${idx + 1}`,
        name,
        category: mapNearbyCategory(n.category || name),
        distance: distance || 'Nearby',
      }
    })
    .filter((n): n is NonNullable<typeof n> => n !== null)
    .slice(0, 20)

  const videos = dom.videos
    .filter((v) => /youtube\.com|youtu\.be/i.test(v.youtubeUrl))
    .slice(0, 6)
    .map((v, idx) => ({
      label: cleanStr(v.label) || `Project Video ${idx + 1}`,
      youtubeUrl: cleanStr(v.youtubeUrl),
    }))

  const brochureUrl = isSafePublicImageUrl(dom.brochureUrl) ?? null

  const candidatePayload: Record<string, unknown> = {
    slug: slugBase,
    name: rawName,
    builder_name: builderName || undefined,
    location: location || undefined,
    city: city || 'Pune',
    lat: dom.lat ?? harvested.lat ?? undefined,
    lng: dom.lng ?? harvested.lng ?? undefined,
    tagline: tagline || undefined,
    description: description || undefined,
    rera_status: reraIds.length > 0 ? 'registered' : undefined,
    rera_id: reraIds[0] || undefined,
    rera_link: reraIds.length > 0 ? 'https://www.maharera.maharashtra.gov.in/projects-search-result' : null,
    rera_registrations: reraRegistrations,
    possession_date: possessionDate ?? undefined,
    land_parcel_acres: landParcelAcres,
    total_towers: totalTowers,
    floors_per_tower: floorsPerTower,
    construction_status: constructionStatus,
    pros: pros.length > 0 ? pros : undefined,
    // Note: projectSchema requires cons.min(1) if provided, so omit when empty.
    cons: cons.length > 0 ? cons : undefined,
    amenities: amenities.length > 0 ? amenities : undefined,
    internal_amenities: internalAmenities,
    external_amenities: externalAmenities,
    bank_approvals: bankApprovals,
    nearby_locations: nearbyLocations,
    images: galleryImages,
    master_plan_images: masterPlanImages,
    floor_plan_images: floorPlanImages,
    videos,
    brochure_url: brochureUrl,
    is_published: false,
    unitConfigs: dedupedUnitConfigs,
  }

  const parsed = projectSchema.parse(candidatePayload)

  const allImageUrls = Array.from(
    new Set([
      ...galleryImages,
      ...masterPlanImages,
      ...floorPlanImages,
      ...dedupedUnitConfigs.map((u) => u.floor_plan).filter((u): u is string => Boolean(u)),
    ]),
  )

  return {
    payload: parsed,
    sourceUrl: capture.sourceUrl,
    imageUrls: allImageUrls,
    stats: {
      unitConfigsCount: dedupedUnitConfigs.length,
      galleryCount: galleryImages.length,
      masterPlansCount: masterPlanImages.length,
      floorPlansCount: floorPlanImages.length,
      amenitiesCount: amenities.length + internalAmenities.length + externalAmenities.length,
      reraCount: reraIds.length,
    },
  }
}
