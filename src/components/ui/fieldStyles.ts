import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface FieldMeta {
  label: string
  hint?: ReactNode
  error?: string
  /** Visually hide the label (still read by screen readers). */
  hideLabel?: boolean
  optional?: boolean
}

export function describedBy(id: string, hint?: ReactNode, error?: string): string | undefined {
  return [error && `${id}-error`, hint && !error && `${id}-hint`].filter(Boolean).join(' ') || undefined
}

export const controlClasses = (invalid: boolean) =>
  cn(
    'block w-full rounded-control border bg-surface px-3 text-base text-fg placeholder:text-fg-subtle',
    'focus:outline-2 focus:outline-offset-0 disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-fg-subtle',
    invalid
      ? 'border-danger-600 focus:outline-danger-200'
      : 'border-border-strong focus:border-primary-500 focus:outline-primary-200',
  )
