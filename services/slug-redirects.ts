import { createStaticSupabaseClient } from '@/lib/supabase-server'

/** Returns the current slug if `oldSlug` was renamed, else null. Cookie-free, safe in layouts/pages. */
export async function resolveSlugRedirect(
  entity: 'project' | 'blog',
  oldSlug: string
): Promise<string | null> {
  const supabase = createStaticSupabaseClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('slug_redirects')
    .select('new_slug')
    .eq('entity_type', entity)
    .eq('old_slug', oldSlug)
    .maybeSingle()
  if (error) {
    console.error('[resolveSlugRedirect]', error.message, error.code)
    return null
  }
  return data?.new_slug ?? null
}
