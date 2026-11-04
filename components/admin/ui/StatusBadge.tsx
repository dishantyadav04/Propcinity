import {
  Ban,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Flame,
  Handshake,
  Mail,
  MailOpen,
  Phone,
  Reply,
  Snowflake,
  ThermometerSun,
  Trophy,
  XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Badge from '@/components/ui/Badge'

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

type StatusKind = 'lead' | 'project' | 'blog' | 'contact' | 'intent'

type StatusMeta = { label: string; tone: Tone; icon: LucideIcon }

const LEAD_STATUS: Record<string, StatusMeta> = {
  new: { label: 'New', tone: 'primary', icon: Flame },
  contacted: { label: 'Contacted', tone: 'warning', icon: Phone },
  site_visit_scheduled: { label: 'Visit scheduled', tone: 'primary', icon: CalendarDays },
  site_visit_done: { label: 'Visit done', tone: 'success', icon: CheckCircle2 },
  qualified: { label: 'Qualified', tone: 'success', icon: BadgeCheck },
  negotiating: { label: 'Negotiating', tone: 'warning', icon: Handshake },
  closed_won: { label: 'Closed won', tone: 'success', icon: Trophy },
  closed_lost: { label: 'Closed lost', tone: 'neutral', icon: XCircle },
  rejected: { label: 'Rejected', tone: 'danger', icon: Ban },
}

const PROJECT_STATUS: Record<string, StatusMeta> = {
  published: { label: 'Published', tone: 'success', icon: Eye },
  draft: { label: 'Draft', tone: 'neutral', icon: FileText },
}

const BLOG_STATUS: Record<string, StatusMeta> = {
  published: { label: 'Published', tone: 'success', icon: Eye },
  draft: { label: 'Draft', tone: 'neutral', icon: FileText },
  scheduled: { label: 'Scheduled', tone: 'warning', icon: Clock },
}

const CONTACT_STATUS: Record<string, StatusMeta> = {
  new: { label: 'New', tone: 'primary', icon: Mail },
  read: { label: 'Read', tone: 'neutral', icon: MailOpen },
  replied: { label: 'Replied', tone: 'success', icon: Reply },
}

const INTENT: Record<string, StatusMeta> = {
  hot: { label: 'Hot', tone: 'danger', icon: Flame },
  warm: { label: 'Warm', tone: 'warning', icon: ThermometerSun },
  cold: { label: 'Cold', tone: 'primary', icon: Snowflake },
}

const MAPS: Record<StatusKind, Record<string, StatusMeta>> = {
  lead: LEAD_STATUS,
  project: PROJECT_STATUS,
  blog: BLOG_STATUS,
  contact: CONTACT_STATUS,
  intent: INTENT,
}

const FALLBACK: StatusMeta = { label: 'Unknown', tone: 'neutral', icon: FileText }

export default function StatusBadge({
  kind,
  value,
  label,
  className,
}: {
  kind: StatusKind
  value: string | null | undefined
  label?: string
  className?: string
}) {
  const meta = MAPS[kind][value ?? ''] ?? { ...FALLBACK, label: value ? value.replace(/_/g, ' ') : 'Unknown' }
  const Icon = meta.icon
  return (
    <Badge tone={meta.tone} className={className}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label ?? meta.label}
    </Badge>
  )
}
