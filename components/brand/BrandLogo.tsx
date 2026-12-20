import Image from 'next/image'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  /** 'default' for light backgrounds (dark Prop + vermilion cinity); 'light' for dark surfaces (white Prop + vermilion cinity). */
  variant?: 'default' | 'light'
  /** Rendered height in Tailwind classes, e.g. 'h-5', 'h-6', 'h-7'. Width scales proportionally (1044:125). */
  className?: string
  priority?: boolean
  alt?: string
}

export function BrandLogo({
  variant = 'default',
  className = 'h-5',
  priority = false,
  alt = 'Propcinity',
}: BrandLogoProps) {
  return (
    <Image
      src={variant === 'light' ? '/logo-light.png' : '/logo.png'}
      alt={alt}
      width={1044}
      height={125}
      priority={priority}
      className={cn('w-auto select-none object-contain', className)}
    />
  )
}

interface BrandMarkProps {
  /** 'default' for light backgrounds (vermilion P + dark C); 'light' for dark surfaces (vermilion P + white C). */
  variant?: 'default' | 'light'
  /** Rendered height in Tailwind classes, e.g. 'h-4', 'h-5'. Width scales proportionally (492:144). */
  className?: string
  priority?: boolean
  alt?: string
}

export function BrandMark({
  variant = 'default',
  className = 'h-4',
  priority = false,
  alt = 'Propcinity',
}: BrandMarkProps) {
  return (
    <Image
      src={variant === 'light' ? '/favicon-mark-light.png' : '/favicon-mark.png'}
      alt={alt}
      width={492}
      height={144}
      priority={priority}
      className={cn('w-auto select-none object-contain', className)}
    />
  )
}
