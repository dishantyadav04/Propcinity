import { normalizePhone } from '@/lib/lead-crm'

export type WhatsAppTemplateId =
  | 'first_contact'
  | 'no_answer'
  | 'site_visit'
  | 'brochure'
  | 'nudge'

export type WhatsAppTemplate = {
  id: WhatsAppTemplateId
  label: string
  body: string
}

export const WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: 'first_contact',
    label: 'First contact',
    body: 'Hi {name}, this is {advisor} from Propcinity. You enquired about {project}. I can share the floor plans, pricing and available units. When is a good time to talk?',
  },
  {
    id: 'no_answer',
    label: 'No answer follow-up',
    body: 'Hi {name}, I tried calling you about {project}. I have the latest price sheet and unit availability. Reply here and I will send the details.',
  },
  {
    id: 'site_visit',
    label: 'Site visit confirmation',
    body: 'Hi {name}, your site visit for {project} is confirmed for {date}. Please carry a photo ID. Let me know if you need the location pin or a pickup.',
  },
  {
    id: 'brochure',
    label: 'Brochure and details',
    body: 'Hi {name}, here are the details for {project}: floor plans, amenities, payment plans and current offers. Happy to walk you through anything.',
  },
  {
    id: 'nudge',
    label: 'Gentle nudge',
    body: 'Hi {name}, just checking in about {project}. New inventory has been released this week. Would you like me to reserve a site visit slot?',
  },
]

export type TemplateVars = {
  name?: string | null
  project?: string | null
  advisor?: string | null
  date?: string | null
}

export function renderTemplate(template: string, vars: TemplateVars): string {
  return template
    .replace(/\{name\}/g, vars.name?.trim() || 'there')
    .replace(/\{project\}/g, vars.project?.trim() || 'the project')
    .replace(/\{advisor\}/g, vars.advisor?.trim() || 'the Propcinity team')
    .replace(/\{date\}/g, vars.date?.trim() || 'the scheduled time')
}

export function whatsappUrl(phone: string | null | undefined, text: string): string {
  const normalized = normalizePhone(phone)
  return `https://wa.me/91${normalized}?text=${encodeURIComponent(text)}`
}

export function buildWhatsappUrl(
  lead: { name: string; phone: string | null; projects: { name: string } | null; site_visit_at?: string | null },
  templateId: WhatsAppTemplateId,
  advisorName: string,
): string {
  const template = WHATSAPP_TEMPLATES.find((item) => item.id === templateId) ?? WHATSAPP_TEMPLATES[0]
  const text = renderTemplate(template.body, {
    name: lead.name,
    project: lead.projects?.name ?? null,
    advisor: advisorName,
    date: lead.site_visit_at
      ? new Date(lead.site_visit_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : null,
  })
  return whatsappUrl(lead.phone, text)
}
