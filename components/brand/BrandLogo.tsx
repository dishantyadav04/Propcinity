import Image from 'next/image'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  /** 'default' adapts automatically to light/dark theme; 'light' forces the light-colored Prop wordmark for always-dark surfaces. */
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
  if (variant === 'light') {
    return (
      <Image
        src="/logo-light.png"
        alt={alt}
        width={1044}
        height={125}
        priority={priority}
        className={cn('w-auto select-none object-contain', className)}
      />
    )
  }

  return (
    <span className="inline-flex items-center">
      <Image
        src="/logo.png"
        alt={alt}
        width={1044}
        height={125}
        priority={priority}
        className={cn('w-auto select-none object-contain dark:hidden', className)}
      />
      <Image
        src="/logo-light.png"
        alt={alt}
        width={1044}
        height={125}
        priority={priority}
        className={cn('hidden w-auto select-none object-contain dark:block', className)}
      />
    </span>
  )
}

interface BrandMarkProps {
  /** 'default' adapts automatically to light/dark theme; 'light' forces the light-colored mark for always-dark surfaces. */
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
  if (variant === 'light') {
    return (
      <Image
        src="/favicon-mark-light.png"
        alt={alt}
        width={492}
        height={144}
        priority={priority}
        className={cn('w-auto select-none object-contain', className)}
      />
    )
  }

  return (
    <span className="inline-flex items-center">
      <Image
        src="/favicon-mark.png"
        alt={alt}
        width={492}
        height={144}
        priority={priority}
        className={cn('w-auto select-none object-contain dark:hidden', className)}
      />
      <Image
        src="/favicon-mark-light.png"
        alt={alt}
        width={492}
        height={144}
        priority={priority}
        className={cn('hidden w-auto select-none object-contain dark:block', className)}
      />
    </span>
  )
}
