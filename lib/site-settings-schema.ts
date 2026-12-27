import { z } from 'zod'

const optionalHttpUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === '' || /^https?:\/\//i.test(v), 'URL must start with http:// or https://')

const optionalEmail = z
  .string()
  .trim()
  .max(150)
  .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Enter a valid email address')

export const siteContactSchema = z.object({
  generalEmail: optionalEmail,
  contactEmail: optionalEmail,
  privacyEmail: optionalEmail,
  legalEmail: optionalEmail,
  grievanceEmail: optionalEmail,
  phone: z.string().trim().max(30),
  address: z.string().trim().max(240),
  socialLinks: z.object({
    instagram: optionalHttpUrl,
    linkedin: optionalHttpUrl,
    youtube: optionalHttpUrl,
    x: optionalHttpUrl,
  }),
})

const foirRatio = z.number().min(0).max(0.8)

export const siteLoanRulesSchema = z.object({
  foirByBand: z.object({
    excellent: foirRatio,
    good: foirRatio,
    fair: foirRatio,
    poor: foirRatio,
    unknown: foirRatio,
  }),
  defaultWomanConcessionPct: z.number().min(0).max(2),
})

export const siteFaqItemSchema = z.object({
  question: z.string().trim().min(3, 'Question is required').max(300),
  answer: z.string().trim().min(3, 'Answer is required').max(2000),
})

export const siteDocChecklistItemSchema = z.object({
  id: z.string().trim().min(1).max(60),
  group: z.string().trim().min(1).max(80),
  label: z.string().trim().min(2).max(240),
})

export const siteLoanDocChecklistSchema = z.object({
  baseKyc: z.array(siteDocChecklistItemSchema).max(20),
  salaried: z.array(siteDocChecklistItemSchema).max(20),
  selfEmployed: z.array(siteDocChecklistItemSchema).max(20),
  propertyUc: z.array(siteDocChecklistItemSchema).max(20),
  propertyRtm: z.array(siteDocChecklistItemSchema).max(20),
})

export const siteLegalPagesSchema = z.object({
  aboutHtml: z.string().max(40_000),
  termsHtml: z.string().max(60_000),
  privacyHtml: z.string().max(60_000),
  cookiesHtml: z.string().max(40_000),
})

export const siteSettingsPatchSchema = z
  .object({
    contact: siteContactSchema.optional(),
    loanRules: siteLoanRulesSchema.optional(),
    generalFaqs: z.array(siteFaqItemSchema).max(50).optional(),
    loanFaqs: z.array(siteFaqItemSchema).max(50).optional(),
    loanDocChecklist: siteLoanDocChecklistSchema.optional(),
    legalPages: siteLegalPagesSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Provide at least one settings section to update',
  })

export type SiteSettingsPatchInput = z.infer<typeof siteSettingsPatchSchema>
