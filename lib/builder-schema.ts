import { z } from 'zod'

export const builderSchema = z.object({
  name: z.string().min(1),
  website: z.string().optional().nullable(),
  headquartered: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  years_in_business: z.coerce.number().int().min(0).optional().nullable(),
  total_projects_delivered: z.coerce.number().int().min(0).optional().nullable(),
  logo_url: z.string().optional().nullable(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
})
