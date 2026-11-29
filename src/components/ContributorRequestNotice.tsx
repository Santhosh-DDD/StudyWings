import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { contributorRequestSchema, fieldErrors } from '../lib/authSchemas'
import { useAuth } from '../hooks/useAuth'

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
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {rejected ? 'Submit a new contributor request' : 'Request contributor access'}
        </button>
      )}
    </div>
  )
}

function RequestForm({ onDone }: { onDone: () => void }) {
  const { requestContributorAccess } = useAuth()
  const id = useId()
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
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
    setError(null)
    const res = await requestContributorAccess(parsed.data.message)
    setSubmitting(false)
    if (res.error) setError(res.error)
    else onDone()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <label htmlFor={`${id}-msg`} className="block text-sm font-medium text-slate-800">
        Why would you like to contribute? <span className="font-normal text-slate-500">(optional)</span>
      </label>
      <textarea
        id={`${id}-msg`}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={3}
        maxLength={1000}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-indigo-500 focus:outline-2 focus:outline-indigo-200"
      />
      {error && (
        <p id={`${id}-err`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Submitting…' : 'Submit request'}
        </button>
        <button
          type="button"
          onClick={onDone}
          disabled={submitting}
          className="inline-flex min-h-11 items-center justify-center rounded-lg px-4 font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

const tones = {
  info: 'border-sky-200 bg-sky-50 text-sky-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  danger: 'border-red-200 bg-red-50 text-red-900',
} as const

function Banner({
  tone,
  icon,
  children,
}: {
  tone: keyof typeof tones
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <div role="status" className={`flex gap-3 rounded-xl border p-4 text-sm ${tones[tone]}`}>
      {icon}
      <div className="space-y-1">{children}</div>
    </div>
  )
}
