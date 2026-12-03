import { Flag } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import {
  createReport,
  REASONS_FOR_TARGET,
  REPORT_REASON_LABELS,
  reportSchema,
  type ReportReason,
  type ReportTarget,
} from '../services/reports'
import { Button, type ButtonProps, Modal, Select, Textarea, useToast } from './ui'

const TITLES: Record<ReportTarget, string> = {
  resource: 'Report this resource',
  subject: 'Report a syllabus problem',
  practice_question: 'Report this AI question',
}

interface ReportModalProps {
  open: boolean
  target: ReportTarget
  targetId: string
  /** Shown under the title, e.g. the resource title. */
  itemLabel?: string
  onClose: () => void
  onReported?: () => void
}

export function ReportModal({ open, target, targetId, itemLabel, onClose, onReported }: ReportModalProps) {
  const { toast } = useToast()
  const reasons = REASONS_FOR_TARGET[target]
  const [reason, setReason] = useState<ReportReason>(reasons[0])
  const [details, setDetails] = useState('')
  const [errors, setErrors] = useState<{ reason?: string; details?: string; form?: string }>({})
  const [sending, setSending] = useState(false)
  const formId = useId()

  function close() {
    if (sending) return
    setErrors({})
    onClose()
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    const parsed = reportSchema.safeParse({ target, targetId, reason, details })
    if (!parsed.success) {
      const next: typeof errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if (key === 'reason') next.reason = issue.message
        else if (key === 'details') next.details = issue.message
        else next.form = issue.message
      }
      setErrors(next)
      return
    }
    setSending(true)
    setErrors({})
    try {
      await createReport(parsed.data)
      toast({ tone: 'success', title: 'Report sent', description: 'An administrator will review it. Track it in My reports.' })
      setDetails('')
      setReason(reasons[0])
      onReported?.()
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Could not send your report. Please try again.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!sending}
      title={TITLES[target]}
      description={itemLabel ? <span className="break-words">{itemLabel}</span> : 'Tell us what is wrong so an administrator can review it.'}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={sending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={sending}>
            {sending ? 'Sending…' : 'Send report'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        <Select
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value as ReportReason)}
          options={reasons.map((r) => ({ value: r, label: REPORT_REASON_LABELS[r] }))}
          error={errors.reason}
        />
        <Textarea
          label="Details"
          optional
          hint="Page number, unit or what is incorrect helps us fix it faster."
          rows={4}
          maxLength={2000}
          showCount
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          error={errors.details}
        />
        {errors.form && (
          <p role="alert" className="text-sm text-danger-700">
            {errors.form}{' '}
            {errors.form.includes('My reports') && (
              <Link to="/my-reports" className="focus-ring rounded font-medium underline">
                Open My reports
              </Link>
            )}
          </p>
        )}
      </form>
    </Modal>
  )
}

interface ReportButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  target: ReportTarget
  targetId: string
  itemLabel?: string
  /** Visible button text. */
  text?: string
}

/** Report trigger + modal. Renders nothing for signed-out visitors (RLS requires a signed-in reporter). */
export function ReportButton({ target, targetId, itemLabel, text = 'Report', variant = 'ghost', ...props }: ReportButtonProps) {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const [reported, setReported] = useState(false)
  if (!session) return null
  return (
    <>
      <Button
        variant={variant}
        onClick={() => setOpen(true)}
        disabled={reported}
        leftIcon={<Flag className="size-4" aria-hidden="true" />}
        aria-label={itemLabel ? `${reported ? 'Reported' : text}: ${itemLabel}` : undefined}
        {...props}
      >
        {reported ? 'Reported' : text}
      </Button>
      <ReportModal
        open={open}
        target={target}
        targetId={targetId}
        itemLabel={itemLabel}
        onClose={() => setOpen(false)}
        onReported={() => setReported(true)}
      />
    </>
  )
}
