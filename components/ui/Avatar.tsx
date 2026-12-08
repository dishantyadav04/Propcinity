import Image from 'next/image'
import { cn } from '@/lib/utils'

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'P'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const SIZES = {
  sm: { box: 'h-9 w-9 text-xs', px: 36 },
  md: { box: 'h-12 w-12 text-sm', px: 48 },
  lg: { box: 'h-16 w-16 text-base', px: 64 },
}

export interface AvatarProps {
  name: string
  src?: string | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const cfg = SIZES[size]

  if (src) {
    return (
      <div className={cn('relative shrink-0 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface-raised)]', cfg.box, className)}>
        <Image
          src={src}
          alt={name}
          width={cfg.px}
          height={cfg.px}
          className="h-full w-full object-cover"
          unoptimized
        />
      </div>
    )
  }

  return (
    <div
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--primary)]/20 bg-[var(--primary-light)] font-bold text-[var(--primary)]',
        cfg.box,
        className,
      )}
    >
      {getInitials(name)}
    </div>
  )
}

export default Avatar
