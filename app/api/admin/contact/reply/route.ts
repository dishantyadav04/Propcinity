import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { Resend } from 'resend'
import { logAdminAction } from '@/lib/admin-audit-server'
import { logger } from '@/lib/logger'

export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const replySchema = z.object({
    messageId: z.string().uuid(),
    replyBody: z.string().trim().min(1).max(5000),
  })
  const body = await request.json().catch(() => null)
  const parsed = replySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const { messageId, replyBody } = parsed.data

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'DB error' }, { status: 500 })

  const { data: msg } = await supabase
    .from('contact_messages')
    .select('name, email')
    .eq('id', messageId)
    .single()

  if (!msg?.email) return NextResponse.json({ error: 'No email on record' }, { status: 400 })

  try {
    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) throw new Error('RESEND_API_KEY not configured')

    const resend = new Resend(apiKey)
    await resend.emails.send({
      from: 'Propcinity <hello@propcinity.com>',
      to: msg.email,
      subject: 'Re: Your message to Propcinity',
      text: replyBody,
    })
  } catch (err) {
    logger.error('[contact/reply] Resend failed:', { detail: err })
    return NextResponse.json({ error: 'Failed to send reply email' }, { status: 500 })
  }

  const { error: statusError } = await supabase
    .from('contact_messages')
    .update({ status: 'replied' })
    .eq('id', messageId)
  if (statusError) logger.error('[contact/reply] status update failed after email sent:', { detail: statusError })

  await logAdminAction(request, {
    action: 'contact.replied',
    entityType: 'contact',
    entityId: messageId,
    summary: `Replied to contact ${msg.name ?? 'message'}`,
    meta: { email: msg.email },
  })

  return NextResponse.json({ success: true })
}
