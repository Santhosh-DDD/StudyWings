import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const paddings = { none: '', sm: 'p-3 sm:p-4', md: 'p-4 sm:p-6', lg: 'p-5 sm:p-8' } as const

export interface CardProps extends ComponentProps<'div'> {
  padding?: keyof typeof paddings
  /** Adds hover elevation for clickable cards. */
  interactive?: boolean
}

export function Card({ padding = 'md', interactive = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-surface shadow-card',
        interactive && 'transition-shadow hover:shadow-raised',
        paddings[padding],
        className,
      )}
      {...props}
    />
  )
}

export interface CardHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Heading level for the title. */
  as?: 'h2' | 'h3' | 'h4'
  className?: string
}

export function CardHeader({ title, description, actions, as: Heading = 'h2', className }: CardHeaderProps) {
  return (
    <div className={cn('mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', className)}>
      <div className="min-w-0">
        <Heading className="text-lg font-semibold text-fg">{title}</Heading>
        {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
