import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { contributorRequestSchema, fieldErrors } from '../lib/authSchemas'
import { cn } from '../lib/cn'
import { Button, Textarea } from './ui'

/** Shows the signed-in user's contributor request status and lets students (re)apply. */
export default function ContributorRequestNotice() {
  const { role, contributorRequest } = useAuth()
  const [open, setOpen] = useState(false)

  if (role === 'admin') return null

  if (role === 'contributor') {
    return (
      <Banner tone="success" icon={<CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />}>
        <p className="font-medium">You are an approved contributor.</p>
        <p>You can upload notes, PYQs and syllabus documents for admin review.</p>
      </Banner>
    )
  }

  if (contributorRequest?.status === 'pending') {
    return (
      <Banner tone="info" icon={<Clock className="size-5 shrink-0" aria-hidden="true" />}>
        <p className="font-medium">Your contributor request is pending review.</p>
        <p>
          An administrator will review it. Until then you have student access. Contributor tools unlock only after
          approval.
        </p>
      </Banner>
    )
  }

  const rejected = contributorRequest?.status === 'rejected'

  return (
    <div className="space-y-3">
      {rejected && (
        <Banner tone="danger" icon={<XCircle className="size-5 shrink-0" aria-hidden="true" />}>
          <p className="font-medium">Your contributor request was not approved.</p>
          {contributorRequest.rejection_reason && (
            <p>
              <span className="font-medium">Reason:</span> {contributorRequest.rejection_reason}
            </p>
          )}
          <p>You still have full student access. You may submit a new request.</p>
        </Banner>
      )}
      {open ? (
        <RequestForm onDone={() => setOpen(false)} />
      ) : (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {rejected ? 'Submit a new contributor request' : 'Request contributor access'}
        </Button>
      )}
    </div>
  )
}

function RequestForm({ onDone }: { onDone: () => void }) {
  const { requestContributorAccess } = useAuth()
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const parsed = contributorRequestSchema.safeParse({ message })
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).message ?? 'Check your message.')
      return
    }
    setSubmitting(true)
    setError(undefined)
    const res = await requestContributorAccess(parsed.data.message)
    setSubmitting(false)
    if (res.error) setError(res.error)
    else onDone()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-card border border-border bg-surface p-4">
      <Textarea
        label="Why would you like to contribute?"
        optional
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={3}
        maxLength={1000}
        showCount
        error={error}
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" loading={submitting}>
          {submitting ? 'Submitting…' : 'Submit request'}
        </Button>
        <Button variant="ghost" onClick={onDone} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

const tones = {
  info: 'border-info-200 bg-info-50 text-info-900',
  success: 'border-success-200 bg-success-50 text-success-900',
  danger: 'border-danger-200 bg-danger-50 text-danger-900',
} as const

function Banner({ tone, icon, children }: { tone: keyof typeof tones; icon: ReactNode; children: ReactNode }) {
  return (
    <div role="status" className={cn('flex gap-3 rounded-card border p-4 text-sm', tones[tone])}>
      {icon}
      <div className="space-y-1">{children}</div>
    </div>
  )
}
