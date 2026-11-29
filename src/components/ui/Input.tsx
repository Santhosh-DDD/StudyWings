import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { controlClasses, describedBy, type FieldMeta } from './fieldStyles'
import { FormField } from './FormField'

export interface InputProps extends Omit<ComponentProps<'input'>, 'id'>, FieldMeta {
  id?: string
  /** Element rendered inside the right edge of the input (e.g. a toggle button). */
  endAdornment?: ReactNode
  containerClassName?: string
}

export function Input({
  id,
  label,
  hint,
  error,
  hideLabel,
  optional,
  endAdornment,
  className,
  containerClassName,
  ...props
}: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <FormField
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      optional={optional}
      className={containerClassName}
    >
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, hint, error)}
          className={cn(controlClasses(!!error), 'min-h-11 py-2', endAdornment ? 'pr-12' : undefined, className)}
          {...props}
        />
        {endAdornment && <div className="absolute inset-y-0 right-0 flex items-center">{endAdornment}</div>}
      </div>
    </FormField>
  )
}
