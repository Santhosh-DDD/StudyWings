import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import type { FieldMeta } from './fieldStyles'

/** Label + hint + error wrapper shared by Input, Select and Textarea. */
export function FormField({
  id,
  label,
  hint,
  error,
  hideLabel,
  optional,
  children,
  className,
}: FieldMeta & { id: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className={cn('block text-sm font-medium text-fg', hideLabel && 'sr-only')}>
        {label}
        {optional && <span className="font-normal text-fg-subtle"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
