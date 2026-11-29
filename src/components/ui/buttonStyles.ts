import { cn } from '../../lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 text-fg-inverse hover:bg-primary-700 active:bg-primary-800',
  secondary: 'border border-border-strong bg-surface text-fg hover:bg-surface-sunken',
  ghost: 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
  danger: 'bg-danger-600 text-fg-inverse hover:bg-danger-700',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-10 gap-1.5 px-3 text-sm',
  md: 'min-h-11 gap-2 px-4 text-sm sm:text-base',
  lg: 'min-h-12 gap-2 px-5 text-base',
}

/** Classes for anything that should look like a button (e.g. router Links). */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  fullWidth = false,
  className?: string,
): string {
  return cn(
    'focus-ring inline-flex items-center justify-center rounded-control font-medium whitespace-nowrap transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:pointer-events-none aria-disabled:opacity-60',
    variants[variant],
    sizes[size],
    fullWidth && 'w-full',
    className,
  )
}
