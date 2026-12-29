// Labels for the admin URL segments that are not record ids. Keep this in sync
// with app/admin/*, otherwise the header falls back to "Detail".
export const SEGMENT_LABELS: Record<string, string> = {
  projects: 'Projects',
  builders: 'Builders',
  blogs: 'Blogs',
  banks: 'Banks',
  landmarks: 'Landmarks',
  'webp-converter': 'WebP Converter',
  applications: 'Loan Applications',
  rera: 'RERA',
  leads: 'Leads',
  contact: 'Contact',
  users: 'Users',
  team: 'Team',
  settings: 'Settings',
  activity: 'Activity',
  analytics: 'Analytics',
  preview: 'Preview',
  login: 'Login',
  new: 'New',
  edit: 'Edit',
}

export type Crumb = { label: string; href?: string }

export function buildBreadcrumbs(pathname: string, detailLabel: string | null): Crumb[] {
  const crumbs: Crumb[] = [{ label: 'Admin', href: '/' }]
  const rawSegments = pathname.split('/').filter(Boolean)
  const segments = rawSegments[0] === 'admin' ? rawSegments.slice(1) : rawSegments

  if (segments.length === 0) {
    crumbs.push({ label: 'Overview' })
    return crumbs
  }

  let path = ''
  segments.forEach((segment, index) => {
    path += `/${segment}`
    const known = SEGMENT_LABELS[segment]
    const isLast = index === segments.length - 1

    if (known) {
      crumbs.push({ label: known, href: isLast ? undefined : path })
      return
    }

    // Unknown segment is a record id. Only the record-provided label is useful.
    crumbs.push({ label: detailLabel ?? 'Detail' })
  })

  return crumbs
}
