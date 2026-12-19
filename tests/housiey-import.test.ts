import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  HousieyCaptureSchema,
  normalizeHousieyCapture,
  parseIndianPriceToInr,
  parsePossessionDateToIso,
} from '@/lib/housiey-import'

const {
  isAdminAuthenticated,
  adminCreateProject,
  invalidateProject,
  logAdminAction,
  captureException,
  createAdminSupabaseClient,
} = vi.hoisted(() => ({
  isAdminAuthenticated: vi.fn(),
  adminCreateProject: vi.fn(),
  invalidateProject: vi.fn(),
  logAdminAction: vi.fn(),
  captureException: vi.fn(),
  createAdminSupabaseClient: vi.fn(),
}))

vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/lib/admin-auth', () => ({ isAdminAuthenticated }))
vi.mock('@/services/projects', () => ({ adminCreateProject }))
vi.mock('@/lib/cache-invalidation', () => ({ invalidateProject }))
vi.mock('@/lib/admin-audit-server', () => ({ logAdminAction }))
vi.mock('@/lib/supabase-server', () => ({ createAdminSupabaseClient }))

import { POST as importHousieyPost } from '@/app/api/admin/projects/import-housiey/route'

function makeCapture() {
  return {
    sourceUrl: 'https://housiey.com/projects/pune/baner/skyline-heights',
    title: 'Skyline Heights in Baner, Pune | Price & Floor Plan | Housiey',
    metaDescription: 'Luxury 2 & 3 BHK residences in Baner, Pune by Skyline Developers.',
    dom: {
      name: 'Skyline Heights in Baner, Pune | Housiey',
      builderName: 'Skyline Developers',
      location: 'Baner',
      city: 'Pune',
      description: 'Thoughtfully planned residences with large balconies and green views.',
      reraIds: ['p52100045678', 'P52100045679'],
      possessionDate: 'Dec 2027',
      constructionStatus: 'Under Construction',
      landParcelAcres: '6.5 acres',
      totalTowers: '4 towers',
      floorsPerTower: '2B+G+24',
      amenities: ['Swimming Pool', 'Clubhouse', 'swimming pool'],
      bankApprovals: ['HDFC Bank', 'SBI'],
      nearbyLocations: [{ name: 'Balewadi High Street', distance: '1.5 km' }],
      galleryImages: [
        'https://cdn.housiey.com/projects/skyline-hero.webp',
        'https://cdn.housiey.com/projects/skyline-club.jpg',
      ],
      masterPlanImages: ['https://cdn.housiey.com/projects/skyline-master-plan.jpg'],
      floorPlanImages: ['https://cdn.housiey.com/projects/skyline-2bhk-plan.jpg'],
      unitConfigs: [
        {
          type: '2 BHK',
          area: '785 sq.ft',
          price: '₹ 88.5 Lakhs*',
          floorPlan: 'https://cdn.housiey.com/projects/skyline-2bhk-plan.jpg',
        },
        {
          type: '3 BHK',
          area: '1,120 sqft',
          price: '₹ 1.32 Cr onwards',
          floorPlan: 'https://cdn.housiey.com/projects/skyline-3bhk-plan.jpg',
        },
      ],
      textLines: ['RERA No: P52100045678'],
    },
  }
}

describe('Housiey import normalizer', () => {
  it('parses Indian real-estate prices accurately', () => {
    expect(parseIndianPriceToInr('₹ 1.25 Cr*')).toEqual({ amount: 12_500_000, isPlus: true })
    expect(parseIndianPriceToInr('85.5 Lakhs')).toEqual({ amount: 8_550_000, isPlus: false })
    expect(parseIndianPriceToInr('₹ 92 L - 1.1 Cr')).toEqual({ amount: 9_200_000, isPlus: true })
    expect(parseIndianPriceToInr('Price on Request')).toBeNull()
  })

  it('parses common Indian possession dates to ISO YYYY-MM-DD', () => {
    expect(parsePossessionDateToIso('Dec 2027')).toBe('2027-12-31')
    expect(parsePossessionDateToIso('Q2 2028')).toBe('2028-06-30')
    expect(parsePossessionDateToIso('15/08/2029')).toBe('2029-08-15')
  })

  it('normalizes a Housiey property capture into a draft project with unit plans and deduplicated media', () => {
    const parsed = HousieyCaptureSchema.parse(makeCapture())
    const normalized = normalizeHousieyCapture(parsed)

    expect(normalized.payload.name).toBe('Skyline Heights')
    expect(normalized.payload.slug).toBe('skyline-heights')
    expect(normalized.payload.is_published).toBe(false)
    expect(normalized.payload.rera_id).toBe('P52100045678')
    expect(normalized.payload.rera_registrations).toHaveLength(2)
    expect(normalized.payload.possession_date).toBe('2027-12-31')
    expect(normalized.payload.land_parcel_acres).toBe(6.5)
    expect(normalized.payload.total_towers).toBe(4)
    expect(normalized.payload.amenities).toEqual(['Swimming Pool', 'Clubhouse'])
    expect(normalized.payload.cons).toBeUndefined()

    expect(normalized.payload.unitConfigs).toHaveLength(2)
    expect(normalized.payload.unitConfigs?.[0]).toMatchObject({
      type: '2BHK',
      area: 785,
      price: 8_850_000,
      price_is_plus: true,
      floor_plan: 'https://cdn.housiey.com/projects/skyline-2bhk-plan.jpg',
    })
    // Generated DB column must never be set in insert payload
    expect(normalized.payload.unitConfigs?.[0]?.price_per_sqft).toBeUndefined()
    expect(normalized.payload.master_plan_images).toHaveLength(1)
    expect(normalized.payload.floor_plan_images).toHaveLength(2)
    expect(normalized.payload.images).toHaveLength(2)
  })

  it('harvests numeric BHK configs, object amenities from API JSON, and sliding-window textLines configs', () => {
    const parsed = HousieyCaptureSchema.parse({
      sourceUrl: 'https://housiey.com/projects/pune/wakad/emerald-park',
      apiPayloads: {
        project_details: {
          project_name: 'Emerald Park',
          configurations: [
            {
              bhk: 2,
              carpet_area: 760,
              min_price: '₹ 84 Lakhs',
              floor_plan_image: 'https://cdn.housiey.com/emerald-2bhk.jpg',
            },
          ],
          projectAmenities: [
            { amenity_name: 'Gymnasium' },
            { title: 'Jogging Track' },
            { label: 'Kids Play Area' },
          ],
        },
      },
      dom: {
        textLines: [
          '3 BHK',
          'Carpet Area',
          '1,085 Sq. Ft.',
          '₹ 1.18 Cr onwards',
        ],
      },
    })

    const normalized = normalizeHousieyCapture(parsed)
    expect(normalized.payload.name).toBe('Emerald Park')
    expect(normalized.payload.amenities).toEqual(['Gymnasium', 'Jogging Track', 'Kids Play Area'])
    expect(normalized.payload.unitConfigs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: '2BHK', area: 760, price: 8_400_000 }),
        expect.objectContaining({ type: '3BHK', area: 1085, price: 11_800_000, price_is_plus: true }),
      ]),
    )
  })
})

describe('POST /api/admin/projects/import-housiey', () => {
  const originalToken = process.env.RERA_INGEST_TOKEN

  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(false)
    createAdminSupabaseClient.mockReturnValue(null)
    invalidateProject.mockResolvedValue(undefined)
    logAdminAction.mockResolvedValue(undefined)
    process.env.RERA_INGEST_TOKEN = 'test-housiey-token-123'
  })

  afterEach(() => {
    if (originalToken === undefined) delete process.env.RERA_INGEST_TOKEN
    else process.env.RERA_INGEST_TOKEN = originalToken
  })

  it('rejects unauthenticated requests with 401', async () => {
    const req = new NextRequest('http://localhost/api/admin/projects/import-housiey', {
      method: 'POST',
      body: JSON.stringify(makeCapture()),
    })
    const res = await importHousieyPost(req)
    expect(res.status).toBe(401)
  })

  it('returns 400 on invalid payload', async () => {
    isAdminAuthenticated.mockResolvedValue(true)
    const req = new NextRequest('http://localhost/api/admin/projects/import-housiey', {
      method: 'POST',
      body: JSON.stringify({ sourceUrl: 'not-a-url' }),
    })
    const res = await importHousieyPost(req)
    expect(res.status).toBe(400)
    expect(adminCreateProject).not.toHaveBeenCalled()
  })

  it('creates an unpublished draft project, busts cache, and writes audit log for admin sessions', async () => {
    isAdminAuthenticated.mockResolvedValue(true)
    adminCreateProject.mockResolvedValue('11111111-2222-3333-4444-555555555555')

    const req = new NextRequest('http://localhost/api/admin/projects/import-housiey', {
      method: 'POST',
      body: JSON.stringify(makeCapture()),
    })
    const res = await importHousieyPost(req)
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.id).toBe('11111111-2222-3333-4444-555555555555')
    expect(body.editUrl).toBe('/admin/projects/11111111-2222-3333-4444-555555555555/edit')
    expect(adminCreateProject).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Skyline Heights',
        slug: 'skyline-heights',
        is_published: false,
      }),
    )
    expect(invalidateProject).toHaveBeenCalledWith('skyline-heights')
    expect(logAdminAction).toHaveBeenCalledWith(
      req,
      expect.objectContaining({
        action: 'project.imported',
        entityType: 'project',
        entityId: '11111111-2222-3333-4444-555555555555',
      }),
    )
  })

  it('accepts bearer token auth via RERA_INGEST_TOKEN', async () => {
    adminCreateProject.mockResolvedValue('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')

    const req = new NextRequest('http://localhost/api/admin/projects/import-housiey', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-housiey-token-123' },
      body: JSON.stringify(makeCapture()),
    })
    const res = await importHousieyPost(req)
    expect(res.status).toBe(201)
    expect(isAdminAuthenticated).not.toHaveBeenCalled()
  })
})
