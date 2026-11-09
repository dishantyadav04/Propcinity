import { parseCsv } from '@/lib/csv-parse'
import { csvRow } from '@/lib/csv'
import { projectSchema } from '@/lib/project-schema'
import { slugify } from '@/lib/utils'

/** Columns shown in the downloadable template and accepted by the importer. */
export const PROJECT_IMPORT_COLUMNS = [
  'name',
  'slug',
  'builder_name',
  'location',
  'city',
  'rera_status',
  'rera_id',
  'possession_date',
  'construction_status',
  'construction_percent',
  'tagline',
  'description',
  'is_published',
] as const

export const PROJECT_IMPORT_TEMPLATE = [
  PROJECT_IMPORT_COLUMNS.join(','),
  csvRow([
    'Skyline Heights',
    'skyline-heights',
    'Skyline Builders',
    'Baner',
    'Pune',
    'registered',
    'P52100012345',
    '2028-06-30',
    'under_construction',
    '40',
    'A new address in Baner',
    '',
    'false',
  ]),
].join('\n')

const RERA_STATUSES = ['registered', 'expired', 'pending', 'not_registered'] as const
const CONSTRUCTION_STATUSES = ['pre_launch', 'new_launch', 'under_construction', 'ready_to_move'] as const
const TEXT_COLUMNS = ['builder_name', 'location', 'city', 'rera_id', 'tagline', 'description'] as const

const HEADER_ALIASES: Record<string, string> = {
  project_name: 'name',
  builder: 'builder_name',
  builder_name_: 'builder_name',
  possession: 'possession_date',
  status: 'construction_status',
  published: 'is_published',
  percent_complete: 'construction_percent',
}

export interface ProjectImportRow {
  /** 1-based line number in the CSV, including the header. */
  line: number
  name: string
  payload: Record<string, unknown>
  errors: string[]
}

export interface ProjectImportParseResult {
  rows: ProjectImportRow[]
  headerErrors: string[]
}

function normalizeHeader(value: string): string {
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return HEADER_ALIASES[key] ?? key
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/**
 * Parse and validate a projects CSV. Rows with errors are returned with the
 * errors attached so the admin UI can show exactly what to fix; only rows
 * without errors are safe to import.
 */
export function parseProjectImportRows(csv: string): ProjectImportParseResult {
  const table = parseCsv(csv)
  if (table.length === 0) return { rows: [], headerErrors: ['The file is empty.'] }

  const header = table[0].map(normalizeHeader)
  if (!header.includes('name')) {
    return { rows: [], headerErrors: ['The file needs a "name" column.'] }
  }

  const columnIndex = new Map(header.map((column, index) => [column, index]))
  const rows: ProjectImportRow[] = []

  for (let index = 1; index < table.length; index++) {
    const cells = table[index]
    if (cells.every((cell) => !cell.trim())) continue

    const value = (column: string): string => {
      const position = columnIndex.get(column)
      return position === undefined ? '' : (cells[position] ?? '').trim()
    }

    const line = index + 1
    const name = value('name')
    const slug = value('slug') || slugify(name)
    const errors: string[] = []

    if (!name) errors.push('Name is required.')
    if (!slug) errors.push('Slug is required (or add a name so one can be generated).')

    const payload: Record<string, unknown> = { name, slug, is_published: false }

    for (const column of TEXT_COLUMNS) {
      const cell = value(column)
      if (cell) payload[column] = cell
    }

    const possessionDate = value('possession_date')
    if (possessionDate) {
      if (!isIsoDate(possessionDate)) errors.push('possession_date must be a real date in YYYY-MM-DD format.')
      else payload.possession_date = possessionDate
    }

    const reraStatus = value('rera_status').toLowerCase()
    if (reraStatus) {
      if (!RERA_STATUSES.includes(reraStatus as (typeof RERA_STATUSES)[number])) {
        errors.push(`rera_status must be one of: ${RERA_STATUSES.join(', ')}.`)
      } else {
        payload.rera_status = reraStatus
      }
    }

    const constructionStatus = value('construction_status').toLowerCase()
    if (constructionStatus) {
      if (!CONSTRUCTION_STATUSES.includes(constructionStatus as (typeof CONSTRUCTION_STATUSES)[number])) {
        errors.push(`construction_status must be one of: ${CONSTRUCTION_STATUSES.join(', ')}.`)
      } else {
        payload.construction_status = constructionStatus
      }
    }

    const constructionPercent = value('construction_percent').replace(/%$/, '')
    if (constructionPercent) {
      const percent = Number(constructionPercent)
      if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
        errors.push('construction_percent must be a whole number between 0 and 100.')
      } else {
        payload.construction_percent = percent
      }
    }

    const published = value('is_published').toLowerCase()
    if (published) {
      if (['true', '1', 'yes'].includes(published)) payload.is_published = true
      else if (['false', '0', 'no'].includes(published)) payload.is_published = false
      else errors.push('is_published must be true or false.')
    }

    const parsed = projectSchema.safeParse(payload)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${issue.path.join('.') || 'row'}: ${issue.message}`)
      }
    }

    rows.push({
      line,
      name: name || `Row ${line}`,
      payload: parsed.success ? (parsed.data as Record<string, unknown>) : payload,
      errors,
    })
  }

  if (rows.length === 0) return { rows: [], headerErrors: ['No data rows found.'] }
  return { rows, headerErrors: [] }
}
