import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const MIGRATIONS_DIR = path.join(process.cwd(), 'supabase', 'migrations')

function loadMigrations(): Array<{ name: string; sql: string }> {
  if (!fs.existsSync(MIGRATIONS_DIR)) return []
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({
      name,
      sql: fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'),
    }))
}

function stripSqlComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')
}

describe('Supabase migrations & RLS security invariants', () => {
  const migrations = loadMigrations()
  const combinedSql = migrations.map((m) => stripSqlComments(m.sql)).join('\n')

  it('enables row level security on every table created in migrations', () => {
    const createdTables = new Set<string>()
    const droppedTables = new Set<string>()
    const rlsEnabledTables = new Set<string>()

    for (const m of migrations) {
      const clean = stripSqlComments(m.sql)
      for (const match of clean.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z0-9_]+)"?/gi)) {
        createdTables.add(match[1].toLowerCase())
      }
      for (const match of clean.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?([a-z0-9_]+)"?/gi)) {
        droppedTables.add(match[1].toLowerCase())
      }
      for (const match of clean.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:public\.)?"?([a-z0-9_]+)"?\s+enable\s+row\s+level\s+security/gi)) {
        rlsEnabledTables.add(match[1].toLowerCase())
      }
    }

    const activeTables = [...createdTables].filter((t) => !droppedTables.has(t))
    const missingRls = activeTables.filter((t) => !rlsEnabledTables.has(t))

    expect(missingRls).toEqual([])
  })

  it('keeps sensitive internal tables locked down without public anon SELECT policies', () => {
    const sensitiveTables = [
      'admin_users',
      'admin_recovery_codes',
      'admin_audit_log',
      'admin_settings',
      'advisors',
      'advisor_recovery_codes',
      'loan_applications',
      'loan_application_events',
      'background_jobs',
    ]

    for (const table of sensitiveTables) {
      const anonSelectPolicy = new RegExp(
        `create\\s+policy\\s+[^;]+\\s+on\\s+(?:public\\.)?${table}\\b[^;]*for\\s+select[^;]*to\\s+anon`,
        'i',
      )
      expect(combinedSql).not.toMatch(anonSelectPolicy)
    }
  })

  it('revokes anon/authenticated execute on internal SECURITY DEFINER functions', () => {
    const hardening = migrations.find((m) => m.name.includes('security_hardening_rls_functions'))
    expect(hardening).toBeDefined()
    expect(hardening!.sql).toMatch(/revoke execute on function public\.get_lead_stats\(\) from public, anon, authenticated/i)
    expect(hardening!.sql).toMatch(/revoke execute on function public\.handle_new_user\(\) from public, anon, authenticated/i)
  })

  it('keeps generated Database types file present and exporting core tables', () => {
    const dbTypesPath = path.join(process.cwd(), 'types', 'database.ts')
    expect(fs.existsSync(dbTypesPath)).toBe(true)
    const content = fs.readFileSync(dbTypesPath, 'utf8')
    expect(content).toContain('export type Database =')
    expect(content).toContain('projects:')
    expect(content).toContain('leads:')
    expect(content).toContain('loan_applications:')
    expect(content).toContain('rera_dossiers:')
  })
})
