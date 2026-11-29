import { useCallback, useRef, useState } from 'react'
import type { z } from 'zod'
import { fieldErrors } from '../lib/authSchemas'
import { ServiceError } from '../services/academic'

/**
 * Client-side zod validation + submit with duplicate-click protection.
 * Service errors that name a field are shown on that field.
 */
export function useFormSubmit() {
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const submit = useCallback(async (schema: z.ZodType, values: unknown, action: () => Promise<void>) => {
    if (inFlight.current) return false
    const parsed = schema.safeParse(values)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      setFormError(null)
      return false
    }
    inFlight.current = true
    setErrors({})
    setFormError(null)
    setSubmitting(true)
    try {
      await action()
      return true
    } catch (err) {
      if (err instanceof ServiceError && err.field) setErrors({ [err.field]: err.message })
      else setFormError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      return false
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }, [])

  return { submitting, errors, formError, submit }
}
