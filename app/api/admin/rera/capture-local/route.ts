import { randomBytes } from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { reraCacheKeys } from '@/lib/cache-keys'
import { CaptureEnvelopeSchema, normalizeReraId } from '@/lib/rera/capture-format'
import { adminIngestReraCapture, type ReraIngestResult } from '@/services/rera-dossiers'

export const runtime = 'nodejs'

interface CaptureJob {
  id: string
  reraId: string
  status: 'running' | 'ingesting' | 'done' | 'error'
  startedAt: number
  finishedAt: number | null
  logs: string[]
  error: string | null
  cancelled: boolean
  outFile: string
  ingestResult: ReraIngestResult | null
  child: ChildProcess | null
}

const globalJobs = globalThis as typeof globalThis & {
  __propcinityReraCaptureJobs?: Map<string, CaptureJob>
}

const jobs = (globalJobs.__propcinityReraCaptureJobs ??= new Map<string, CaptureJob>())

const PORTAL_PATH_RE = /\/public\/project\/view\/\d+|ProjectSummaryView/i
const PROJECT_LINE_RE = /Project:\s*(P[A-Z]{0,2}\d{11,13})/i

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

function isLocalhost(request: NextRequest): boolean {
  const hostHeader = (request.headers.get('host') ?? '').toLowerCase()
  const host = hostHeader.replace(/:\d+$/, '').replace(/^\[|\]$/g, '')
  return host === 'localhost' || host === 'admin.localhost' || host === '127.0.0.1' || host === '::1'
}

function safePortalUrl(candidate: string | undefined): string | null {
  if (!candidate) return null
  try {
    const parsed = new URL(candidate.trim())
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    const host = parsed.hostname.toLowerCase()
    if (!host.endsWith('maharashtra.gov.in') && !host.endsWith('mahaonline.gov.in')) return null
    if (!PORTAL_PATH_RE.test(parsed.pathname)) return null
    return parsed.toString()
  } catch {
    return null
  }
}

function appendLog(job: CaptureJob, chunk: string) {
  for (const rawLine of chunk.split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (!line.trim()) continue
    job.logs.push(line)
    if (job.logs.length > 80) {
      job.logs.splice(0, job.logs.length - 80)
    }
    const match = line.match(PROJECT_LINE_RE)
    if (match?.[1]) {
      job.reraId = match[1].toUpperCase()
    }
  }
}

function snapshot(job: CaptureJob) {
  return {
    jobId: job.id,
    reraId: job.reraId,
    status: job.status,
    logs: [...job.logs],
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    ingestResult: job.ingestResult,
  }
}

function findRunningJob(): CaptureJob | null {
  for (const job of jobs.values()) {
    if (job.status === 'running' || job.status === 'ingesting') return job
  }
  return null
}

/**
 * POST /api/admin/rera/capture-local
 * Launches a visible local Chromium session (human-in-the-loop) so the admin can
 * solve MahaRERA's CAPTCHA themselves. When the project tabs are captured, the route
 * automatically ingests the resulting snapshot into Supabase and busts the RERA cache.
 */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  if (!isLocalhost(request)) {
    return NextResponse.json(
      {
        error: 'local_only',
        message:
          'Interactive browser capture can only open Chromium when running Propcinity locally (localhost). On production, use "Fetch Now" or upload a captured JSON file.',
      },
      { status: 403, headers: noStore() },
    )
  }

  const body = (await request.json().catch(() => ({}))) as {
    reraId?: string
    officialUrl?: string
  }

  const reraId = body.reraId ? normalizeReraId(body.reraId) : ''
  if (body.reraId && !reraId) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Invalid RERA ID format.' },
      { status: 400, headers: noStore() },
    )
  }

  const existing = findRunningJob()
  if (existing) {
    return NextResponse.json({ ...snapshot(existing), reused: true }, { headers: noStore() })
  }

  const scriptPath = path.join(process.cwd(), 'scripts', 'capture-maharera.mjs')
  try {
    await fs.access(scriptPath)
  } catch {
    return NextResponse.json(
      { error: 'spawn_failed', message: 'Capture script not found at scripts/capture-maharera.mjs.' },
      { status: 500, headers: noStore() },
    )
  }

  const jobId = randomBytes(12).toString('hex')
  const outFile = path.join(os.tmpdir(), `propcinity-rera-${jobId}.json`)
  const directUrl = safePortalUrl(body.officialUrl)

  const args = [scriptPath, '--auto-save', `--out-file=${outFile}`]
  if (directUrl) {
    args.push(directUrl)
  } else if (reraId) {
    args.push(reraId)
  }
  if (reraId) {
    args.push(`--rera-id=${reraId}`)
  }

  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  const job: CaptureJob = {
    id: jobId,
    reraId: reraId || '',
    status: 'running',
    startedAt: Date.now(),
    finishedAt: null,
    logs: [
      directUrl
        ? `Launching Chromium at ${directUrl} — complete CAPTCHA if prompted...`
        : reraId
          ? `Launching Chromium at MahaRERA search for ${reraId} — solve CAPTCHA and open View Details...`
          : 'Launching Chromium at MahaRERA search...',
    ],
    error: null,
    cancelled: false,
    outFile,
    ingestResult: null,
    child,
  }
  jobs.set(jobId, job)

  child.stdout?.on('data', (buf: Buffer) => appendLog(job, buf.toString('utf8')))
  child.stderr?.on('data', (buf: Buffer) => appendLog(job, buf.toString('utf8')))

  child.on('error', (err) => {
    job.child = null
    job.status = 'error'
    job.error = err.message
    job.finishedAt = Date.now()
  })

  child.on('close', async (code) => {
    job.child = null
    if (job.cancelled) {
      job.status = 'error'
      job.error = 'Capture cancelled by admin.'
      job.finishedAt = Date.now()
      await fs.unlink(outFile).catch(() => {})
      return
    }

    if (code !== 0) {
      job.status = 'error'
      job.error =
        job.logs.slice().reverse().find((l) => /error|failed|could not|neither/i.test(l)) ??
        `Capture exited with code ${code ?? -1}.`
      job.finishedAt = Date.now()
      await fs.unlink(outFile).catch(() => {})
      return
    }

    job.status = 'ingesting'
    appendLog(job, 'Saving captured MahaRERA dossier to Supabase...')

    try {
      const rawText = await fs.readFile(outFile, 'utf8')
      const parsed = CaptureEnvelopeSchema.safeParse(JSON.parse(rawText))
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? 'Captured envelope failed validation.')
      }
      const result = await adminIngestReraCapture(parsed.data)
      await Promise.all(reraCacheKeys(result.reraId).map((key) => invalidateCache(key)))

      job.reraId = result.reraId
      job.ingestResult = result
      job.status = 'done'
      job.error = null
      appendLog(
        job,
        `Synced ${result.reraId} to Supabase (${result.changesCount} change${result.changesCount === 1 ? '' : 's'}, ${result.snapshotCount} snapshot${result.snapshotCount === 1 ? '' : 's'}).`,
      )
    } catch (err) {
      job.status = 'error'
      job.error = err instanceof Error ? err.message : 'Failed to save captured dossier to Supabase.'
    } finally {
      job.finishedAt = Date.now()
      await fs.unlink(outFile).catch(() => {})
    }
  })

  return NextResponse.json(snapshot(job), { headers: noStore() })
}

/** GET /api/admin/rera/capture-local?jobId=... — poll capture job progress */
export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()
  if (!isLocalhost(request)) {
    return NextResponse.json({ error: 'local_only', message: 'Localhost only.' }, { status: 403, headers: noStore() })
  }

  const jobId = new URL(request.url).searchParams.get('jobId') ?? ''
  const job = jobs.get(jobId)
  if (!job) {
    return NextResponse.json({ error: 'not_found', message: 'Capture job not found.' }, { status: 404, headers: noStore() })
  }
  return NextResponse.json(snapshot(job), { headers: noStore() })
}

/** DELETE /api/admin/rera/capture-local?jobId=... — cancel an active capture job */
export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()
  if (!isLocalhost(request)) {
    return NextResponse.json({ error: 'local_only', message: 'Localhost only.' }, { status: 403, headers: noStore() })
  }

  const jobId = new URL(request.url).searchParams.get('jobId') ?? ''
  const job = jobs.get(jobId)
  if (job) {
    job.cancelled = true
    job.status = 'error'
    job.error = 'Capture cancelled by admin.'
    job.finishedAt = Date.now()
    try {
      job.child?.kill()
    } catch {
      // Process may already have exited.
    }
  }
  return NextResponse.json({ ok: true }, { headers: noStore() })
}
