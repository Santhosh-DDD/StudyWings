import { useId, type ComponentProps } from 'react'
import { cn } from '../../lib/cn'
import { controlClasses, describedBy, type FieldMeta } from './fieldStyles'
import { FormField } from './FormField'

export interface TextareaProps extends Omit<ComponentProps<'textarea'>, 'id'>, FieldMeta {
  id?: string
  /** Show "used / max" when maxLength is set. */
  showCount?: boolean
  containerClassName?: string
}

export function Textarea({
  id,
  label,
  hint,
  error,
  hideLabel,
  optional,
  showCount = false,
  rows = 4,
  className,
  containerClassName,
  value,
  maxLength,
  ...props
}: TextareaProps) {
  const autoId = useId()
  const textareaId = id ?? autoId
  const length = typeof value === 'string' ? value.length : 0
  return (
    <FormField
      id={textareaId}
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      optional={optional}
      className={containerClassName}
    >
      <textarea
        id={textareaId}
        rows={rows}
        value={value}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(textareaId, hint, error)}
        className={cn(controlClasses(!!error), 'py-2', className)}
        {...props}
      />
      {showCount && maxLength !== undefined && (
        <p className="text-right text-xs text-fg-subtle" aria-live="polite">
          {length} / {maxLength}
        </p>
      )}
    </FormField>
  )
}
