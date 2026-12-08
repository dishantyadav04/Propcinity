import { Resend } from 'resend'

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured')
  }

  return new Resend(apiKey)
}

function e(str: string | undefined | null): string {
  if (!str) return ''
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function sendBuyerConfirmation(data: {
  name: string
  email?: string
  phone: string
  projectName: string
  preferredDate: string
  preferredTime: string
  bookingRef: string
}): Promise<void> {
  if (!data.email) return

  await getResendClient().emails.send({
    from: 'Propcinity <hello@propcinity.com>',
    to: data.email,
    subject: `Consultation Confirmed - ${e(data.projectName)}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        <h2>Hi ${e(data.name)},</h2>
        <p>Your consultation is confirmed.</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0;">
          <tr><td style="padding:8px;color:#666;">Project</td><td style="padding:8px;"><strong>${e(data.projectName)}</strong></td></tr>
          <tr><td style="padding:8px;color:#666;">Date</td><td style="padding:8px;">${e(data.preferredDate)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Time</td><td style="padding:8px;">${e(data.preferredTime)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Reference</td><td style="padding:8px;">${e(data.bookingRef)}</td></tr>
        </table>
        <p>Our advisor will call you within 2 hours to confirm.</p>
        <p style="color:#666;font-size:13px;">No builder contact. No spam. 100% free for buyers.</p>
        <p>- Propcinity Team</p>
      </div>
    `,
  })
}

export async function sendContactMessageAlert(data: {
  name: string
  email?: string | null
  phone?: string | null
  subject?: string | null
  message: string
}): Promise<void> {
  await getResendClient().emails.send({
    from: 'Propcinity <hello@propcinity.com>',
    to: process.env.OPS_EMAIL!,
    subject: `New contact message - ${e(data.name)}${data.subject ? ` - ${e(data.subject)}` : ''}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        <h2>New contact message</h2>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:8px;color:#666;">Name</td><td style="padding:8px;"><strong>${e(data.name)}</strong></td></tr>
          <tr><td style="padding:8px;color:#666;">Email</td><td style="padding:8px;">${e(data.email)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Phone</td><td style="padding:8px;">${e(data.phone)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Subject</td><td style="padding:8px;">${e(data.subject)}</td></tr>
        </table>
        <p style="white-space:pre-wrap;">${e(data.message)}</p>
      </div>
    `,
  })
}

export async function sendOpsAlert(data: {
  name: string
  phone: string
  projectName: string
  intentLabel: 'hot' | 'warm' | 'cold'
  intentScore: number
  timeline: string
  budgetReady: string
  financeType: string
  decisionMaker: string
  preferredDate?: string
  preferredTime?: string
  familyJoining?: boolean
  bookingRef: string
}): Promise<void> {
  const colors = { hot: '#EF4444', warm: '#F59E0B', cold: '#94A3B8' }
  const color = colors[data.intentLabel]
  const urgency = data.intentLabel === 'hot'
    ? '<p style="color:#EF4444;font-weight:bold;font-size:18px;">CALL WITHIN 2 HOURS</p>'
    : ''

  await getResendClient().emails.send({
    from: 'Propcinity Leads <leads@propcinity.com>',
    to: process.env.OPS_EMAIL!,
    subject: `[${data.intentLabel.toUpperCase()}] New Lead - ${e(data.name)} - ${e(data.projectName)}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        ${urgency}
        <div style="background:${color}22;border:2px solid ${color};border-radius:8px;padding:16px;margin-bottom:20px;">
          <span style="color:${color};font-weight:bold;font-size:20px;">
            ${data.intentLabel.toUpperCase()} - Score: ${data.intentScore}/100
          </span>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:8px;color:#666;">Name</td><td style="padding:8px;"><strong>${e(data.name)}</strong></td></tr>
          <tr><td style="padding:8px;color:#666;">Phone</td><td style="padding:8px;"><strong>${e(data.phone)}</strong></td></tr>
          <tr><td style="padding:8px;color:#666;">Project</td><td style="padding:8px;">${e(data.projectName)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Timeline</td><td style="padding:8px;">${e(data.timeline)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Budget</td><td style="padding:8px;">${e(data.budgetReady)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Finance</td><td style="padding:8px;">${e(data.financeType)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Decision Maker</td><td style="padding:8px;">${e(data.decisionMaker)}</td></tr>
          <tr><td style="padding:8px;color:#666;">Date</td><td style="padding:8px;">${e(data.preferredDate || 'Not set')}</td></tr>
          <tr><td style="padding:8px;color:#666;">Time</td><td style="padding:8px;">${e(data.preferredTime || 'Not set')}</td></tr>
          <tr><td style="padding:8px;color:#666;">Family Joining</td><td style="padding:8px;">${data.familyJoining ? 'Yes' : 'No'}</td></tr>
          <tr><td style="padding:8px;color:#666;">Ref</td><td style="padding:8px;">${e(data.bookingRef)}</td></tr>
        </table>
      </div>
    `,
  })
}

export async function sendCaseMessageNotification(data: {
  recipientEmail?: string | null
  recipientName: string
  caseId: string
  senderLabel: string
  preview: string
  caseUrl: string
}): Promise<void> {
  if (!data.recipientEmail || !process.env.RESEND_API_KEY) return
  try {
    await getResendClient().emails.send({
      from: 'Propcinity Consulting <hello@propcinity.com>',
      to: data.recipientEmail,
      subject: `New update on your Propcinity case (${e(data.caseId.slice(0, 8))})`,
      html: `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
          <h2>Hi ${e(data.recipientName)},</h2>
          <p><strong>${e(data.senderLabel)}</strong> posted an update on your consulting case:</p>
          <blockquote style="border-left:3px solid #FF4500;padding:8px 14px;color:#333;margin:16px 0;">
            ${e(data.preview.slice(0, 220))}
          </blockquote>
          <p><a href="${e(data.caseUrl)}" style="display:inline-block;background:#FF4500;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">Open Case File</a></p>
          <p style="color:#666;font-size:12px;">Propcinity is free for buyers. You can manage notifications inside your case settings.</p>
        </div>
      `,
    })
  } catch (err) {
    console.error('[resend] case message notification skipped:', err instanceof Error ? err.message : 'error')
  }
}
