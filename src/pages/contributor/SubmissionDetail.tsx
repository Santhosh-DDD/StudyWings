import { ArrowLeft, Eye, FileText, Pencil, XCircle } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SubmissionForm } from '../../components/contributor/SubmissionForm'
import { SubmissionStatusBadge } from '../../components/contributor/SubmissionStatusBadge'
import { ErrorState } from '../../components/ErrorState'
import { Badge, Button, buttonClasses, Card, EmptyState, Skeleton, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { formatBytes } from '../../lib/format'
import { RESOURCE_TYPE_LABELS } from '../../services/browse'
import {
  downloadMySubmissionFile,
  getMySubmission,
  STATUS_LABELS,
  updateSubmission,
  type SubmissionDetail as Submission,
} from '../../services/submissions'

// pdf.js is large; load it only when the contributor asks for a preview.
const PdfViewer = lazy(() => import('../../components/pdf/PdfViewer').then((m) => ({ default: m.PdfViewer })))

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function SubmissionDetail() {
  const { id = '' } = useParams()
  const sub = useAsyncData(`my-sub|${id}`, () => getMySubmission(id))

  useEffect(() => {
    document.title = `${sub.data?.title ?? 'Submission'} · StudyWings`
  }, [sub.data?.title])

  const back = (
    <Link to="/contributor/submissions" className="focus-ring inline-flex min-h-11 items-center gap-1 rounded text-sm font-medium text-fg-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden="true" />
      My submissions
    </Link>
  )

  if (sub.error)
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={sub.error} onRetry={sub.reload} />
      </div>
    )
  if (sub.loading)
    return (
      <div className="space-y-4">
        <span className="sr-only" role="status">
          Loading submission…
        </span>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-48" />
      </div>
    )
  if (!sub.data)
    return (
      <div className="space-y-4">
        {back}
        <EmptyState
          icon={<FileText />}
          title="Submission not found"
          description="It may not exist, or it belongs to another account."
          action={
            <Link to="/contributor/submissions" className={buttonClasses('primary')}>
              My submissions
            </Link>
          }
        />
      </div>
    )

  return (
    <div className="space-y-5">
      {back}
      <SubmissionView key={`${sub.data.id}-${sub.data.storage_path}-${sub.data.status}`} s={sub.data} onChanged={sub.reload} />
    </div>
  )
}

function SubmissionView({ s, onChanged }: { s: Submission; onChanged: () => void }) {
  const { toast } = useToast()
  const [editing, setEditing] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const editable = s.status === 'pending' || s.status === 'rejected'
  const preview = useAsyncData(`my-sub-file|${s.storage_path}`, () => downloadMySubmissionFile(s.storage_path), {
    enabled: previewOpen,
  })

  if (editing) {
    return (
      <Card>
        <h1 className="text-xl font-semibold text-fg">{s.status === 'rejected' ? 'Edit and resubmit' : 'Edit submission'}</h1>
        {s.status === 'rejected' && (
          <p className="mt-1 text-sm text-fg-muted">Saving sends it back to the review queue as pending.</p>
        )}
        <div className="mt-5">
          <SubmissionForm
            initial={{
              title: s.title,
              description: s.description ?? '',
              department: s.department_id,
              regulation: s.regulation_id,
              semester: s.semester_id,
              subject: s.subject_id,
              unit: s.unit_id ?? '',
              resource_type: s.resource_type,
            }}
            currentFile={{ label: `${s.title}.pdf`, size: s.file_size_bytes }}
            submitLabel={s.status === 'rejected' ? 'Resubmit for review' : 'Save changes'}
            onCancel={() => setEditing(false)}
            onSubmit={async (values, file, onProgress) => {
              await updateSubmission(s, values, file, onProgress)
              toast({
                tone: 'success',
                title: s.status === 'rejected' ? 'Resubmitted for review' : 'Submission updated',
              })
              setEditing(false)
              onChanged()
            }}
          />
        </div>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <SubmissionStatusBadge status={s.status} />
              <Badge tone="neutral">{RESOURCE_TYPE_LABELS[s.resource_type]}</Badge>
              {s.unit && <Badge tone="neutral">Unit {s.unit.unit_number}</Badge>}
            </div>
            <h1 className="mt-2 text-2xl font-semibold break-words text-fg">{s.title}</h1>
            <p className="mt-1 text-fg-muted">
              <span className="font-mono">{s.subject.code}</span> · {s.subject.name}
              {s.unit && <span> · {s.unit.title}</span>}
            </p>
            {s.description && <p className="mt-3 max-w-3xl text-fg-muted">{s.description}</p>}
            <dl className="mt-4 grid gap-1 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-4">
              <dt className="text-fg-subtle">Status</dt>
              <dd className="text-fg">{STATUS_LABELS[s.status]}</dd>
              <dt className="text-fg-subtle">Submitted</dt>
              <dd className="text-fg">{dateFormat.format(new Date(s.submitted_at))}</dd>
              {s.reviewed_at && (
                <>
                  <dt className="text-fg-subtle">Reviewed</dt>
                  <dd className="text-fg">{dateFormat.format(new Date(s.reviewed_at))}</dd>
                </>
              )}
              <dt className="text-fg-subtle">File</dt>
              <dd className="text-fg">PDF · {formatBytes(s.file_size_bytes)}</dd>
            </dl>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            {editable && (
              <Button onClick={() => setEditing(true)} leftIcon={<Pencil className="size-4" aria-hidden="true" />}>
                {s.status === 'rejected' ? 'Edit and resubmit' : 'Edit'}
              </Button>
            )}
            {s.status !== 'approved' && (
              <Button
                variant="secondary"
                onClick={() => setPreviewOpen((o) => !o)}
                aria-expanded={previewOpen}
                leftIcon={<Eye className="size-4" aria-hidden="true" />}
              >
                {previewOpen ? 'Hide preview' : 'Preview PDF'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {s.status === 'rejected' && (
        <div role="status" className="flex gap-3 rounded-card border border-danger-200 bg-danger-50 p-4 text-sm text-danger-900">
          <XCircle className="size-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">An admin rejected this submission.</p>
            <p>
              <span className="font-medium">Reason:</span> {s.rejection_reason}
            </p>
            <p>Fix the issue and resubmit — it will go back to the review queue.</p>
          </div>
        </div>
      )}
      {s.status === 'approved' && (
        <p className="text-sm text-fg-muted">
          Approved submissions are published to students and can no longer be edited here.
        </p>
      )}

      {previewOpen &&
        (preview.error ? (
          <ErrorState message={preview.error} onRetry={preview.reload} />
        ) : !preview.data ? (
          <Skeleton className="h-[60dvh]" />
        ) : (
          <Suspense fallback={<Skeleton className="h-[60dvh]" />}>
            <PdfViewer data={preview.data} title={s.title} onRetry={preview.reload} />
          </Suspense>
        ))}
    </>
  )
}
