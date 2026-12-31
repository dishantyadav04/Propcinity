import sanitizeHtml from 'sanitize-html'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { cached, invalidateCache } from '@/lib/server-cache'
import { SANITIZE_CONFIG } from '@/lib/sanitize'
import {
  DEFAULT_CONTACT_SETTINGS,
  DEFAULT_GENERAL_FAQS,
  DEFAULT_LEGAL_PAGES,
  DEFAULT_LOAN_DOC_CHECKLIST,
  DEFAULT_LOAN_FAQS,
  DEFAULT_LOAN_RULES,
  DEFAULT_SITE_SETTINGS,
  type SiteSettings,
} from '@/lib/site-settings-defaults'
import {
  siteContactSchema,
  siteFaqItemSchema,
  siteLegalPagesSchema,
  siteLoanDocChecklistSchema,
  siteLoanRulesSchema,
  type SiteSettingsPatchInput,
} from '@/lib/site-settings-schema'
import { z } from 'zod'
import { logger } from '@/lib/logger'

const SETTINGS_CACHE_KEY = 'site:settings'
const SETTINGS_TTL_MS = 5 * 60 * 1000
const SETTINGS_SWR_MS = 60 * 60 * 1000

const KEYS = {
  contact: 'site_contact',
  loanRules: 'loan_rules',
  generalFaqs: 'general_faqs',
  loanFaqs: 'loan_faqs',
  loanDocChecklist: 'loan_doc_checklist',
  legalPages: 'legal_pages',
} as const

function cleanHtml(raw: string): string {
  return sanitizeHtml(raw, SANITIZE_CONFIG)
}

async function fetchSiteSettings(): Promise<SiteSettings> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return DEFAULT_SITE_SETTINGS

  try {
    const { data, error } = await supabase
      .from('admin_settings')
      .select('key, value')
      .in('key', Object.values(KEYS))

    if (error || !data) return DEFAULT_SITE_SETTINGS

    const byKey = new Map<string, unknown>()
    for (const row of data as Array<{ key: string; value: unknown }>) {
      byKey.set(row.key, row.value)
    }

    const contactParsed = siteContactSchema.safeParse(byKey.get(KEYS.contact))
    const loanRulesParsed = siteLoanRulesSchema.safeParse(byKey.get(KEYS.loanRules))
    const generalFaqsParsed = z.array(siteFaqItemSchema).safeParse(byKey.get(KEYS.generalFaqs))
    const loanFaqsParsed = z.array(siteFaqItemSchema).safeParse(byKey.get(KEYS.loanFaqs))
    const checklistParsed = siteLoanDocChecklistSchema.safeParse(byKey.get(KEYS.loanDocChecklist))
    const legalParsed = siteLegalPagesSchema.safeParse(byKey.get(KEYS.legalPages))

    const rawLegal = legalParsed.success ? legalParsed.data : DEFAULT_LEGAL_PAGES

    return {
      contact: contactParsed.success ? contactParsed.data : DEFAULT_CONTACT_SETTINGS,
      loanRules: loanRulesParsed.success ? loanRulesParsed.data : DEFAULT_LOAN_RULES,
      generalFaqs:
        generalFaqsParsed.success && generalFaqsParsed.data.length > 0
          ? generalFaqsParsed.data
          : DEFAULT_GENERAL_FAQS,
      loanFaqs:
        loanFaqsParsed.success && loanFaqsParsed.data.length > 0
          ? loanFaqsParsed.data
          : DEFAULT_LOAN_FAQS,
      loanDocChecklist: checklistParsed.success ? checklistParsed.data : DEFAULT_LOAN_DOC_CHECKLIST,
      legalPages: {
        aboutHtml: cleanHtml(rawLegal.aboutHtml || DEFAULT_LEGAL_PAGES.aboutHtml),
        termsHtml: cleanHtml(rawLegal.termsHtml || DEFAULT_LEGAL_PAGES.termsHtml),
        privacyHtml: cleanHtml(rawLegal.privacyHtml || DEFAULT_LEGAL_PAGES.privacyHtml),
        cookiesHtml: cleanHtml(rawLegal.cookiesHtml || DEFAULT_LEGAL_PAGES.cookiesHtml),
      },
    }
  } catch (err) {
    logger.error('[site-settings] failed to load settings, using defaults:', { detail: err })
    return DEFAULT_SITE_SETTINGS
  }
}

export async function getSiteSettings(): Promise<SiteSettings> {
  return cached(SETTINGS_CACHE_KEY, SETTINGS_TTL_MS, fetchSiteSettings, {
    staleWhileRevalidateMs: SETTINGS_SWR_MS,
  })
}

export async function adminUpdateSiteSettings(patch: SiteSettingsPatchInput): Promise<SiteSettings> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Supabase admin client unavailable')

  const now = new Date().toISOString()
  const rows: Array<{ key: string; value: unknown; updated_at: string }> = []

  if (patch.contact) rows.push({ key: KEYS.contact, value: patch.contact, updated_at: now })
  if (patch.loanRules) rows.push({ key: KEYS.loanRules, value: patch.loanRules, updated_at: now })
  if (patch.generalFaqs) rows.push({ key: KEYS.generalFaqs, value: patch.generalFaqs, updated_at: now })
  if (patch.loanFaqs) rows.push({ key: KEYS.loanFaqs, value: patch.loanFaqs, updated_at: now })
  if (patch.loanDocChecklist) {
    rows.push({ key: KEYS.loanDocChecklist, value: patch.loanDocChecklist, updated_at: now })
  }
  if (patch.legalPages) {
    rows.push({
      key: KEYS.legalPages,
      value: {
        aboutHtml: cleanHtml(patch.legalPages.aboutHtml),
        termsHtml: cleanHtml(patch.legalPages.termsHtml),
        privacyHtml: cleanHtml(patch.legalPages.privacyHtml),
        cookiesHtml: cleanHtml(patch.legalPages.cookiesHtml),
      },
      updated_at: now,
    })
  }

  if (rows.length > 0) {
    const { error } = await supabase.from('admin_settings').upsert(rows, { onConflict: 'key' })
    if (error) throw new Error(error.message)
  }

  await invalidateCache(SETTINGS_CACHE_KEY)
  return fetchSiteSettings()
}
