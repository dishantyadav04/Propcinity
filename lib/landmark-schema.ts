import { z } from 'zod'
import type { NearbyCategory } from '@/lib/nearby-icons'

export const LANDMARK_CATEGORIES = [
  'school',
  'hospital',
  'mall',
  'supermarket',
  'metro',
  'it_park',
  'park',
  'restaurant',
  'bank',
  'pharmacy',
  'other',
] as const satisfies readonly NearbyCategory[]

export const landmarkCategorySchema = z.enum(LANDMARK_CATEGORIES)

export const landmarkCreateSchema = z.object({
  name: z.string().trim().min(2, 'Landmark name must be at least 2 characters').max(140),
  category: landmarkCategorySchema,
  city: z.string().trim().min(2, 'City is required').max(80),
  locality: z
    .string()
    .trim()
    .max(100)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  lat: z.coerce.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'),
  lng: z.coerce.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'),
  is_active: z.boolean().optional().default(true),
})

export const landmarkUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(140).optional(),
    category: landmarkCategorySchema.optional(),
    city: z.string().trim().min(2).max(80).optional(),
    locality: z
      .string()
      .trim()
      .max(100)
      .optional()
      .nullable()
      .transform((v) => (v === undefined ? undefined : v ? v : null)),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  })

export const landmarkIdSchema = z.string().uuid('Valid landmark id is required')

export const landmarkRecalculateSchema = z.object({
  preview: z.boolean().optional().default(false),
  city: z.string().trim().max(80).optional(),
  projectId: z.string().uuid().optional(),
  projectIds: z.array(z.string().uuid()).max(200).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  maxPerCategory: z.coerce.number().int().min(1).max(10).optional().default(4),
  existing: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        category: z.string(),
        distance: z.string(),
        landmarkId: z.string().optional(),
        source: z.enum(['catalog', 'manual']).optional(),
        distanceMeters: z.number().optional(),
        durationMinutes: z.number().optional(),
        distanceMethod: z.enum(['osrm', 'haversine', 'manual']).optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
      }),
    )
    .optional(),
})

export const landmarkBulkImportSchema = z.object({
  landmarks: z.array(landmarkCreateSchema).min(1, 'Provide at least one landmark').max(500),
})

export type LandmarkCreateInput = z.infer<typeof landmarkCreateSchema>
export type LandmarkUpdateInput = z.infer<typeof landmarkUpdateSchema>
export type LandmarkRecalculateInput = z.infer<typeof landmarkRecalculateSchema>

export interface LandmarkRecord {
  id: string
  name: string
  category: NearbyCategory
  city: string
  locality: string | null
  lat: number
  lng: number
  is_active: boolean
  created_at: string
  updated_at: string
}
