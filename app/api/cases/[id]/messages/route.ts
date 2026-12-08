import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase-server'
import { caseMessageLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { sendCaseMessageNotification } from '@/lib/resend'

const messageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(3000),
  request_ai_assist: z.boolean().optional(),
})

const AI_DISCLAIMER = 'AI assistant — not legal or tax advice.'

function buildSafeAiHelperReply(buyerMessage: string): string {
  const lower = buyerMessage.toLowerCase()
  if (/(legal|title|rera|litigation|agreement|deed|stamp|registration|tax|capital gain|tds)/.test(lower)) {
    return `${AI_DISCLAIMER} Legal title checks, agreement clauses, and tax impact require a licensed advocate or qualified Chartered Accountant. I have flagged this thread so your assigned human advisor can route it to our licensed legal reviewer.`
  }
  if (/(visit|site|tour|schedule|weekend)/.test(lower)) {
    return `${AI_DISCLAIMER} You can request a guided site visit directly from the Visits tab in your Case File, and your advisor will coordinate the schedule without sharing your phone number with developers.`
  }
  return `${AI_DISCLAIMER} I have logged your question in your shared Case File. Your assigned human advisor can review project benchmarks, locality risks, and next steps with you here — click "Hand off to human advisor" anytime for direct follow-up.`
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rl = await checkRateLimit(caseMessageLimiter, getClientIp(req))
  if (rl.limited) {
    return NextResponse.json(
      { error: 'Too many messages. Please wait a moment.' },
      { status: 429, headers: rl.retryAfter ? { 'Retry-After': String(rl.retryAfter) } : undefined },
    )
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 })
  }

  const parsed = messageSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid message payload' }, { status: 400 })
  }

  const { data: caseRow } = await supabase
    .from('cases')
    .select('id, buyer_id, advisor_id')
    .eq('id', id)
    .maybeSingle()

  if (!caseRow || caseRow.buyer_id !== user.id) {
    return NextResponse.json({ error: 'Case not found' }, { status: 404 })
  }

  const { data: buyerMsg, error } = await supabase
    .from('case_messages')
    .insert({
      case_id: id,
      sender_type: 'buyer',
      sender_id: user.id,
      body: parsed.data.body,
    })
    .select('*')
    .single()

  if (error || !buyerMsg) {
    console.error('[api/cases/messages] insert failed:', error?.code)
    return NextResponse.json({ error: 'Could not send message' }, { status: 500 })
  }

  const admin = createAdminSupabaseClient()
  let aiMessage = null

  if (admin) {
    await admin.from('cases').update({ updated_at: new Date().toISOString() }).eq('id', id)

    if (parsed.data.request_ai_assist) {
      const { data: aiRow } = await admin
        .from('case_messages')
        .insert({
          case_id: id,
          sender_type: 'ai',
          sender_id: null,
          body: buildSafeAiHelperReply(parsed.data.body),
        })
        .select('*')
        .single()
      aiMessage = aiRow ?? null
    }

    if (caseRow.advisor_id) {
      const { data: advisor } = await admin
        .from('advisors')
        .select('name, email')
        .eq('id', caseRow.advisor_id)
        .maybeSingle()

      if (advisor?.email) {
        const baseUrl = process.env.NEXT_PUBLIC_ADVISOR_URL || `${process.env.NEXT_PUBLIC_APP_URL || ''}/advisor`
        void sendCaseMessageNotification({
          recipientEmail: advisor.email,
          recipientName: advisor.name,
          caseId: id,
          senderLabel: 'Buyer',
          preview: parsed.data.body,
          caseUrl: `${baseUrl.replace(/\/$/, '')}/cases/${id}`,
        })
      }
    }
  }

  return NextResponse.json({ message: buyerMsg, aiMessage }, { status: 201, headers: noStore() })
}
