/** Dossier disclosure tabs shared by the server route (deep links) and the client tab UI. */
export type DisclosureTabId =
  | 'overview'
  | 'construction'
  | 'buildings'
  | 'sales'
  | 'financials'
  | 'legal'
  | 'professionals'
  | 'complaints'
  | 'changelog'

export const DISCLOSURE_TAB_IDS: DisclosureTabId[] = [
  'overview',
  'construction',
  'buildings',
  'sales',
  'financials',
  'legal',
  'professionals',
  'complaints',
  'changelog',
]
