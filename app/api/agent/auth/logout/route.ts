import { NextRequest, NextResponse } from 'next/server'
import {
  AGENT_COOKIE_NAME,
  AGENT_PRE_AUTH_COOKIE,
  agentCookieOptions,
  deleteAgentSession,
} from '@/lib/agent-auth'
import { noStore } from '@/lib/cache-control'

export async function POST(request: NextRequest) {
  const token = request.cookies.get(AGENT_COOKIE_NAME)?.value
  if (token) {
    await deleteAgentSession(token)
  }

  const response = NextResponse.json({ success: true }, { headers: noStore() })
  response.cookies.set(AGENT_COOKIE_NAME, '', { ...agentCookieOptions(0), maxAge: 0 })
  response.cookies.set(AGENT_PRE_AUTH_COOKIE, '', { ...agentCookieOptions(0), maxAge: 0 })
  return response
}
