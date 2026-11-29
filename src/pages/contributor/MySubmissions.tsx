import { Inbox, Upload } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SubmissionList } from '../../components/contributor/SubmissionList'
import { ErrorState } from '../../components/ErrorState'
import { buttonClasses, EmptyState, Pagination, Skeleton, Tabs } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { listMySubmissions, SUBMISSION_STATUSES, type SubmissionStatus } from '../../services/submissions'

const PAGE_SIZE = 10
const TAB_LABELS: Record<'all' | SubmissionStatus, string> = {
  all: 'All',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
}

export default function MySubmissions() {
  const [params, setParams] = useSearchParams()
  const statusParam = params.get('status')
  const status = (SUBMISSION_STATUSES as readonly string[]).includes(statusParam ?? '') ? (statusParam as SubmissionStatus) : undefined
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)

  useEffect(() => {
    document.title = 'My submissions · StudyWings'
  }, [])

  const list = useAsyncData(`my-subs|${status ?? 'all'}|${page}`, () => listMySubmissions(status, page, PAGE_SIZE))
  const data = list.data ?? list.previousData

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

  let body
  if (list.error && !data) body = <ErrorState message={list.error} onRetry={list.reload} />
  else if (!data)
    body = (
      <div className="space-y-2">
        <span className="sr-only" role="status">
          Loading submissions…
        </span>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )
  else if (data.rows.length === 0)
    body = (
      <EmptyState
        icon={<Inbox />}
        title={status ? `No ${TAB_LABELS[status].toLowerCase()} submissions` : 'No submissions yet'}
        description={status ? 'Try another tab.' : 'Upload your first PDF to get started.'}
        action={
          !status ? (
            <Link to="/contributor/upload" className={buttonClasses('primary')}>
              Upload resource
            </Link>
          ) : undefined
        }
      />
    )
  else
    body = (
      <div className={`space-y-4 ${list.loading ? 'opacity-60' : ''}`}>
        <SubmissionList rows={data.rows} />
        <Pagination
          page={page}
          pageCount={Math.ceil(data.total / PAGE_SIZE)}
          onPageChange={(p) => update({ page: p > 1 ? String(p) : null })}
          label="Submission pages"
        />
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-semibold text-fg">My submissions</h1>
        <Link to="/contributor/upload" className={buttonClasses('primary', 'md', false, 'w-full sm:w-auto')}>
          <Upload className="size-4" aria-hidden="true" />
          Upload resource
        </Link>
      </div>
      <Tabs
        label="Filter by status"
        value={status ?? 'all'}
        onChange={(id) => update({ status: id === 'all' ? null : id, page: null })}
        items={(['all', ...SUBMISSION_STATUSES] as const).map((id) => ({ id, label: TAB_LABELS[id], content: body }))}
      />
    </div>
  )
}
