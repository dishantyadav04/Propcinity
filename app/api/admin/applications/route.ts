import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { LOAN_APPLICATION_STATUSES, type LoanApplicationStatusValue } from '@/lib/loan-application-schema'
import { adminListLoanApplications } from '@/services/loan-applications'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** GET /api/admin/applications — list & filter loan applications (admin auth required) */
export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const params = new URL(request.url).searchParams
  const rawStatus = params.get('status')
  const search = params.get('q') ?? undefined

  let status: LoanApplicationStatusValue | undefined
  if (rawStatus && rawStatus !== 'all') {
    if (!(LOAN_APPLICATION_STATUSES as readonly string[]).includes(rawStatus)) {
      return NextResponse.json({ error: 'Invalid status filter' }, { status: 400, headers: noStore() })
    }
    status = rawStatus as LoanApplicationStatusValue
  }

  try {
    const applications = await adminListLoanApplications({ status, search })
    return NextResponse.json({ applications }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/applications] list error')
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load loan applications' }, { status: 500, headers: noStore() })
  }
}
