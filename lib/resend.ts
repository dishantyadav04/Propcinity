import { Resend } from 'resend'
import { withRetry } from '@/lib/resilience'
import { logger } from '@/lib/logger'

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured')
  }

  return new Resend(apiKey)
}

async function sendEmailWithRetry(
  payload: Parameters<Resend['emails']['send']>[0],
): Promise<void> {
  await withRetry(
    async () => {
      const result = await getResendClient().emails.send(payload)
      if (result.error) {
        const err = new Error(result.error.message || 'Resend API error') as Error & {
          statusCode?: number
        }
        err.statusCode = (result.error as { statusCode?: number }).statusCode
        throw err
      }
    },
    { maxAttempts: 3, baseDelayMs: 300, maxDelayMs: 2500 },
  )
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

  await sendEmailWithRetry({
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
  await sendEmailWithRetry({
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

  await sendEmailWithRetry({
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

export async function sendAgentInviteEmail(data: {
  name: string
  email: string
  setupUrl: string
  roles: string[]
  isReset?: boolean
}): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false

  const roleText = data.roles.join(' & ')
  const subject = data.isReset
    ? 'Reset your Propcinity Agent 2FA & password'
    : 'You are invited to Propcinity Agent Portal'

  await sendEmailWithRetry({
    from: 'Propcinity <hello@propcinity.com>',
    to: data.email,
    subject,
    html: `
      <div style="font-family:sans-serif;max-width:580px;margin:0 auto;color:#111;">
        <h2>Hi ${e(data.name)},</h2>
        <p>${
          data.isReset
            ? 'An administrator reset your two-factor authenticator for the Propcinity Agent Portal. Use the one-time link below to set up a new password and authenticator app.'
            : `You have been invited to the Propcinity Agent Portal with access to: <strong>${e(roleText)}</strong>.`
        }</p>
        <p style="margin:24px 0;">
          <a href="${e(data.setupUrl)}" style="display:inline-block;background:#C83600;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;">
            ${data.isReset ? 'Re-enroll Authenticator' : 'Activate Agent Account'}
          </a>
        </p>
        <p style="font-size:13px;color:#555;">This single-use link expires in 48 hours. You will be asked to create a strong password and scan a QR code with Google Authenticator, Authy, or 1Password.</p>
        <p style="font-size:12px;color:#777;word-break:break-all;">Direct link: ${e(data.setupUrl)}</p>
      </div>
    `,
  })
  return true
}

export async function sendAgentSecurityAlert(data: {
  subject: string
  agentName: string
  agentEmail: string
  detail: string
  ip?: string
}): Promise<void> {
  if (!process.env.RESEND_API_KEY || !process.env.OPS_EMAIL) return
  try {
    await sendEmailWithRetry({
      from: 'Propcinity Security <hello@propcinity.com>',
      to: process.env.OPS_EMAIL,
      subject: `[Agent Security] ${e(data.subject)}`,
      html: `
        <div style="font-family:sans-serif;max-width:580px;margin:0 auto;color:#111;">
          <h2>${e(data.subject)}</h2>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:6px;color:#666;">Agent</td><td style="padding:6px;"><strong>${e(data.agentName)}</strong> (${e(data.agentEmail)})</td></tr>
            <tr><td style="padding:6px;color:#666;">Detail</td><td style="padding:6px;">${e(data.detail)}</td></tr>
            ${data.ip ? `<tr><td style="padding:6px;color:#666;">IP</td><td style="padding:6px;">${e(data.ip)}</td></tr>` : ''}
            <tr><td style="padding:6px;color:#666;">Time (UTC)</td><td style="padding:6px;">${new Date().toISOString()}</td></tr>
          </table>
        </div>
      `,
    })
  } catch (err) {
    logger.error('[resend] Failed to send agent security alert:', { detail: err })
  }
}
