import { cn } from '@/lib/utils'

export type CardVariant = 'surface' | 'raised' | 'dark' | 'tint'

const VARIANT_CLASSES: Record<CardVariant, string> = {
  surface: 'bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-sm)] text-[var(--text-primary)]',
  raised: 'bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-primary)]',
  dark: 'bg-[var(--surface-dark)] border border-white/10 text-[var(--text-inverse)] shadow-[var(--shadow-md)]',
  tint: 'bg-[var(--primary-light)] border border-[var(--primary)]/20 text-[var(--text-primary)]',
}

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  interactive?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
}

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
}

export function Card({
  variant = 'surface',
  interactive = false,
  padding = 'md',
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius)]',
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        interactive && 'card-hover',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export default Card
