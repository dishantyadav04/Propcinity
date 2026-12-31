import { NextRequest, NextResponse, after } from 'next/server'
import { z } from 'zod'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { contactLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { sendContactMessageAlert } from '@/lib/resend'
import { withIdempotency } from '@/lib/idempotency'
import { logger } from '@/lib/logger'

const contactSchema = z.object({
  name:    z.string().trim().min(2).max(100),
  email:   z.string().email().optional().or(z.literal('')),
  phone:   z.string().max(20).optional(),
  subject: z.string().trim().max(200).optional(),
  message: z.string().trim().min(5).max(2000),
})

export async function POST(req: NextRequest) {
  // Rate limit
  const ip = getClientIp(req)
  const { limited, retryAfter } = await checkRateLimit(contactLimiter, `contact:${ip}`)
  if (limited) {
    return NextResponse.json(
      { error: 'Too many submissions. Try again later.' },
      { status: 429, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined }
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = contactSchema.safeParse(body)
  if (!parsed.success) {
    logger.warn('[contact] Validation failed:', { detail: JSON.stringify(parsed.error.flatten()) })
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  const { name, email, phone, subject, message } = parsed.data

  return withIdempotency(req, { scope: 'contact', payload: parsed.data }, async () => {
    const supabase = createAdminSupabaseClient()
    if (!supabase) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }

    const { error } = await supabase.from('contact_messages').insert({
      name,
      email: email || null,
      phone: phone || null,
      subject: subject || null,
      message,
    })

    if (error) {
      logger.error('Contact insert error:', { detail: error })
      return NextResponse.json({ error: 'Failed to submit message' }, { status: 500 })
    }

    after(async () => {
      try {
        await sendContactMessageAlert({ name, email, phone, subject, message })
      } catch (err) {
        logger.error('Contact alert email error:', { detail: err })
      }
    })

    return NextResponse.json({ success: true })
  })
}
