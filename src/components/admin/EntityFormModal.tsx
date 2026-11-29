import { AlertCircle } from 'lucide-react'
import { useId, type FormEvent, type ReactNode } from 'react'
import { Button, Modal } from '../ui'

interface EntityFormModalProps {
  open: boolean
  title: string
  description?: string
  submitLabel: string
  submitting: boolean
  formError: string | null
  onClose: () => void
  onSubmit: () => void
  children: ReactNode
}

/** Modal with a single form; submit button lives in the footer via the form attribute. */
export function EntityFormModal({
  open,
  title,
  description,
  submitLabel,
  submitting,
  formError,
  onClose,
  onSubmit,
  children,
}: EntityFormModalProps) {
  const formId = useId()
  function handle(e: FormEvent) {
    e.preventDefault()
    onSubmit()
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      dismissible={!submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting} fullWidth className="sm:w-auto">
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={submitting} fullWidth className="sm:w-auto">
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handle} noValidate className="space-y-4">
        {formError && (
          <div role="alert" className="flex gap-2 rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-900">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        )}
        {children}
      </form>
    </Modal>
  )
}
