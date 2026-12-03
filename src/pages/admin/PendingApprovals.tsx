import { CheckCircle2, ChevronRight, Inbox, XCircle } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorState } from '../../components/ErrorState'
import { Badge, Button, Card, EmptyState, Modal, Pagination, Skeleton, Textarea, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { cn } from '../../lib/cn'
import { formatBytes } from '../../lib/format'
import {
  approveSubmission,
  downloadSubmissionFile,
  listPendingSubmissions,
  rejectSubmission,
  type PendingSubmission,
} from '../../services/approvals'
import { RESOURCE_TYPE_LABELS } from '../../services/browse'
import { ServiceError } from '../../services/academic'

const PdfViewer = lazy(() => import('../../components/pdf/PdfViewer').then((m) => ({ default: m.PdfViewer })))

const PAGE_SIZE = 10
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function PendingApprovals() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const selectedId = params.get('id')

  useEffect(() => {
    document.title = 'Pending approvals · StudyWings'
  }, [])

  const queue = useAsyncData(`pending|${page}`, () => listPendingSubmissions(page, PAGE_SIZE))
  const data = queue.data ?? queue.previousData
  const selected = data?.rows.find((r) => r.id === selectedId) ?? null

  function update(changes: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  }

  function afterReview() {
    update({ id: null })
    queue.reload()
  }

  let list
  if (queue.error && !data) list = <ErrorState message={queue.error} onRetry={queue.reload} />
  else if (!data)
    list = (
      <div className="space-y-2">
        <span className="sr-only" role="status">
          Loading review queue…
        </span>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    )
  else if (data.rows.length === 0)
    list = <EmptyState icon={<Inbox />} title="Nothing to review" description="New contributor uploads will appear here." />
  else
    list = (
      <div className="space-y-3">
        <ul className={cn('divide-y divide-border overflow-hidden rounded-card border border-border bg-surface', queue.loading && 'opacity-60')}>
          {data.rows.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => update({ id: s.id })}
                aria-current={s.id === selectedId ? 'true' : undefined}
                className={cn(
                  'focus-ring flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted',
                  s.id === selectedId && 'bg-primary-50',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{s.title}</p>
                  <p className="mt-0.5 truncate text-sm text-fg-muted">
                    <span className="font-mono">{s.subject.code}</span>
                    {s.unit && ` · Unit ${s.unit.unit_number}`} · {RESOURCE_TYPE_LABELS[s.resource_type]}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-fg-subtle">
                    {s.contributor} · {dateFormat.format(new Date(s.submitted_at))}
                  </p>
                </div>
                <ChevronRight className="size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <Pagination
          page={page}
          pageCount={Math.ceil(data.total / PAGE_SIZE)}
          onPageChange={(p) => update({ page: p > 1 ? String(p) : null, id: null })}
          label="Review queue pages"
        />
      </div>
    )

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Pending approvals</h1>
        <p className="mt-1 text-fg-muted">
          {data ? `${data.total} waiting · oldest first` : 'Review contributor uploads before they are published.'}
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <section aria-label="Review queue">{list}</section>
        <section aria-label="Selected submission">
          {selected ? (
            <ReviewPanel key={selected.id} s={selected} onDone={afterReview} onClose={() => update({ id: null })} />
          ) : (
            data &&
            data.rows.length > 0 && (
              <Card className="hidden text-center text-fg-muted lg:block">Select a submission to preview and review it.</Card>
            )
          )}
        </section>
      </div>
    </div>
  )
}

function ReviewPanel({ s, onDone, onClose }: { s: PendingSubmission; onDone: () => void; onClose: () => void }) {
  const { toast } = useToast()
  const [allowDownload, setAllowDownload] = useState(true)
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  // Synchronous guard: state updates are async, so two rapid clicks could both pass a state check.
  const inFlight = useRef(false)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | undefined>()
  const pdf = useAsyncData(`review-pdf|${s.storage_path}`, () => downloadSubmissionFile(s.storage_path))

  async function approve() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy('approve')
    try {
      await approveSubmission(s.id, s.updated_at, allowDownload)
      toast({ tone: 'success', title: 'Approved and published', description: s.title })
      onDone()
    } catch (err) {
      toast({ tone: 'error', title: 'Not approved', description: err instanceof Error ? err.message : undefined })
      inFlight.current = false
      setBusy(null)
    }
  }

  async function reject() {
    if (inFlight.current) return
    const trimmed = reason.trim()
    if (!trimmed) {
      setReasonError('Enter a reason so the contributor knows what to fix.')
      return
    }
    inFlight.current = true
    setBusy('reject')
    try {
      await rejectSubmission(s.id, trimmed)
      toast({ tone: 'success', title: 'Submission rejected', description: 'The contributor can see your reason.' })
      setRejectOpen(false)
      onDone()
    } catch (err) {
      if (err instanceof ServiceError && err.field === 'reason') setReasonError(err.message)
      else toast({ tone: 'error', title: 'Not rejected', description: err instanceof Error ? err.message : undefined })
      inFlight.current = false
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="warning">Pending</Badge>
              <Badge tone="neutral">{RESOURCE_TYPE_LABELS[s.resource_type]}</Badge>
            </div>
            <h2 className="mt-2 text-xl font-semibold break-words text-fg">{s.title}</h2>
          </div>
          <Button variant="ghost" onClick={onClose} className="lg:hidden">
            Back
          </Button>
        </div>
        <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-4">
          <dt className="text-fg-subtle">Contributor</dt>
          <dd className="text-fg">{s.contributor}</dd>
          <dt className="text-fg-subtle">Subject</dt>
          <dd className="text-fg">
            <span className="font-mono">{s.subject.code}</span> · {s.subject.name}
          </dd>
          {s.unit && (
            <>
              <dt className="text-fg-subtle">Unit</dt>
              <dd className="text-fg">
                Unit {s.unit.unit_number} · {s.unit.title}
              </dd>
            </>
          )}
          <dt className="text-fg-subtle">Submitted</dt>
          <dd className="text-fg">{dateFormat.format(new Date(s.submitted_at))}</dd>
          <dt className="text-fg-subtle">File</dt>
          <dd className="text-fg">PDF · {formatBytes(s.file_size_bytes)}</dd>
        </dl>
        {s.description && <p className="mt-3 text-sm text-fg-muted">{s.description}</p>}

        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg">
            <input
              type="checkbox"
              checked={allowDownload}
              onChange={(e) => setAllowDownload(e.target.checked)}
              className="size-5 rounded border-border-strong accent-primary-600"
            />
            Allow students to download
          </label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              variant="danger"
              onClick={() => {
                setReasonError(undefined)
                setRejectOpen(true)
              }}
              disabled={busy !== null}
              leftIcon={<XCircle className="size-4" aria-hidden="true" />}
            >
              Reject
            </Button>
            <Button
              onClick={() => void approve()}
              loading={busy === 'approve'}
              disabled={busy !== null}
              leftIcon={<CheckCircle2 className="size-4" aria-hidden="true" />}
            >
              Approve and publish
            </Button>
          </div>
        </div>
      </Card>

      {pdf.error ? (
        <ErrorState message={pdf.error} onRetry={pdf.reload} />
      ) : !pdf.data ? (
        <Skeleton className="h-[60dvh]" />
      ) : (
        <Suspense fallback={<Skeleton className="h-[60dvh]" />}>
          <PdfViewer data={pdf.data} title={s.title} onRetry={pdf.reload} />
        </Suspense>
      )}

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject submission"
        description="The contributor will see this reason and can fix and resubmit."
        dismissible={busy !== 'reject'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectOpen(false)} disabled={busy === 'reject'} fullWidth className="sm:w-auto">
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void reject()} loading={busy === 'reject'} fullWidth className="sm:w-auto">
              Reject submission
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setReasonError(undefined)
          }}
          error={reasonError}
          maxLength={1000}
          showCount
          rows={4}
          placeholder="e.g. Pages 3–5 are unreadable. Please upload a clearer scan."
          autoFocus
        />
      </Modal>
    </div>
  )
}
