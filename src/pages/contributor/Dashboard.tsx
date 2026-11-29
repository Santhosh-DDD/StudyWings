import { CheckCircle2, Clock, FileStack, Inbox, Upload, XCircle } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SubmissionList } from '../../components/contributor/SubmissionList'
import { ErrorState } from '../../components/ErrorState'
import { buttonClasses, Card, EmptyState, Skeleton } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { getMyStatusCounts, listMySubmissions } from '../../services/submissions'

export default function ContributorDashboard() {
  useEffect(() => {
    document.title = 'Contributor dashboard · StudyWings'
  }, [])
  const counts = useAsyncData('contrib-counts', getMyStatusCounts)
  const recent = useAsyncData('contrib-recent', () => listMySubmissions(undefined, 1, 5))

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-fg">Contributor dashboard</h1>
          <p className="mt-1 text-fg-muted">Share notes, PYQs and syllabus documents. Admins review every upload.</p>
        </div>
        <Link to="/contributor/upload" className={buttonClasses('primary', 'md', false, 'w-full sm:w-auto')}>
          <Upload className="size-4" aria-hidden="true" />
          Upload resource
        </Link>
      </div>

      <section aria-labelledby="counts-heading">
        <h2 id="counts-heading" className="sr-only">
          Submission counts
        </h2>
        {counts.error ? (
          <ErrorState message={counts.error} onRetry={counts.reload} />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total" value={counts.data?.total} icon={<FileStack />} to="/contributor/submissions" />
            <StatCard label="Pending review" value={counts.data?.pending} icon={<Clock />} to="/contributor/submissions?status=pending" tone="text-warning-700 bg-warning-50" />
            <StatCard label="Approved" value={counts.data?.approved} icon={<CheckCircle2 />} to="/contributor/submissions?status=approved" tone="text-success-700 bg-success-50" />
            <StatCard label="Rejected" value={counts.data?.rejected} icon={<XCircle />} to="/contributor/submissions?status=rejected" tone="text-danger-700 bg-danger-50" />
          </div>
        )}
      </section>

      <section aria-labelledby="recent-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="recent-heading" className="text-lg font-semibold text-fg">
            Recent submissions
          </h2>
          {recent.data && recent.data.total > 5 && (
            <Link to="/contributor/submissions" className="focus-ring inline-flex min-h-11 items-center rounded text-sm font-medium text-primary-700 hover:underline">
              View all
            </Link>
          )}
        </div>
        {recent.error ? (
          <ErrorState message={recent.error} onRetry={recent.reload} />
        ) : !recent.data ? (
          <div className="space-y-2">
            <span className="sr-only" role="status">
              Loading submissions…
            </span>
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : recent.data.rows.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            title="No submissions yet"
            description="Upload your first PDF. It stays private until an admin approves it."
            action={
              <Link to="/contributor/upload" className={buttonClasses('primary')}>
                Upload resource
              </Link>
            }
          />
        ) : (
          <SubmissionList rows={recent.data.rows} />
        )}
      </section>
    </div>
  )
}

function StatCard({
  label,
  value,
  icon,
  to,
  tone = 'text-primary-700 bg-primary-50',
}: {
  label: string
  value: number | undefined
  icon: ReactNode
  to: string
  tone?: string
}) {
  return (
    <Link to={to} className="focus-ring block rounded-card">
      <Card interactive padding="sm" className="flex items-center gap-3">
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-control [&>svg]:size-5 ${tone}`} aria-hidden="true">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm text-fg-muted">{label}</p>
          {value === undefined ? (
            <Skeleton className="mt-1 h-6 w-10" />
          ) : (
            <p className="text-2xl font-semibold text-fg tabular-nums">{value}</p>
          )}
        </div>
      </Card>
    </Link>
  )
}
