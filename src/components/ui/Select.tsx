import { ChevronDown } from 'lucide-react'
import { useId, type ComponentProps } from 'react'
import { cn } from '../../lib/cn'
import { controlClasses, describedBy, type FieldMeta } from './fieldStyles'
import { FormField } from './FormField'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends Omit<ComponentProps<'select'>, 'id' | 'children'>, FieldMeta {
  id?: string
  options: readonly SelectOption[]
  /** Shown as an empty first option. */
  placeholder?: string
  containerClassName?: string
}

export function Select({
  id,
  label,
  hint,
  error,
  hideLabel,
  optional,
  options,
  placeholder,
  className,
  containerClassName,
  ...props
}: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  return (
    <FormField
      id={selectId}
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      optional={optional}
      className={containerClassName}
    >
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(selectId, hint, error)}
          className={cn(controlClasses(!!error), 'min-h-11 appearance-none py-2 pr-10', className)}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle"
          aria-hidden="true"
        />
      </div>
    </FormField>
  )
}
