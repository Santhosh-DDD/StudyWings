import { Flag } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorState } from '../../components/ErrorState'
import { ReportTargetSummary } from '../../components/ReportTargetSummary'
import { Badge, buttonClasses, Card, EmptyState, Pagination, Select, Skeleton, type BadgeTone } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import {
  isReportStatus,
  listMyReports,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  type ReportStatus,
} from '../../services/reports'

const PAGE_SIZE = 10
const reportStatusTone: Record<ReportStatus, BadgeTone> = { open: 'warning', resolved: 'success', dismissed: 'neutral' }
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export default function MyReports() {
  const [params, setParams] = useSearchParams()
  const rawStatus = params.get('status')
  const status = isReportStatus(rawStatus) ? rawStatus : undefined
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)

  const list = useAsyncData(`my-reports|${status ?? ''}|${page}`, () => listMyReports(page, PAGE_SIZE, status))
  const data = list.data ?? list.previousData

  useEffect(() => {
    document.title = 'My reports · StudyWings'
  }, [])

  function update(changes: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      },
      { replace: true },
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-fg">My reports</h1>
          <p className="mt-1 text-fg-muted">Problems you reported and what administrators decided.</p>
        </div>
        <Select
          label="Status"
          containerClassName="w-full sm:w-48"
          value={status ?? ''}
          onChange={(e) => update({ status: e.target.value || null, page: null })}
          placeholder="All statuses"
          options={(['open', 'resolved', 'dismissed'] as const).map((s) => ({ value: s, label: REPORT_STATUS_LABELS[s] }))}
        />
      </div>

      {list.error && !data ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !data ? (
        <div className="space-y-3">
          <span className="sr-only" role="status">
            Loading your reports…
          </span>
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : data.rows.length === 0 ? (
        <EmptyState
          icon={<Flag />}
          title={status ? `No ${REPORT_STATUS_LABELS[status].toLowerCase()} reports` : 'No reports yet'}
          description="Use the Report button on a resource, syllabus or AI question to flag a problem."
          action={
            <Link to="/browse" className={buttonClasses('primary')}>
              Browse resources
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {list.error && (
            <p role="alert" className="text-sm text-danger-700">
              {list.error}
            </p>
          )}
          <ul className={`space-y-3 ${list.loading ? 'opacity-60' : ''}`}>
            {data.rows.map((r) => (
              <li key={r.id}>
                <Card padding="sm" className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={reportStatusTone[r.status]}>{REPORT_STATUS_LABELS[r.status]}</Badge>
                    <Badge tone="neutral">{REPORT_REASON_LABELS[r.reason]}</Badge>
                    <time dateTime={r.created_at} className="ml-auto text-xs text-fg-subtle">
                      Reported {dateFormat.format(new Date(r.created_at))}
                    </time>
                  </div>
                  <ReportTargetSummary report={r} />
                  {r.details && (
                    <p className="text-sm break-words whitespace-pre-line text-fg-muted">
                      <span className="font-medium text-fg-subtle">Your details:</span> {r.details}
                    </p>
                  )}
                  {r.status !== 'open' && (
                    <div className="rounded-control border border-border bg-surface-muted p-3 text-sm">
                      <p className="font-medium text-fg">
                        {r.status === 'resolved' ? 'Resolved' : 'Dismissed'}
                        {r.resolved_at && ` on ${dateFormat.format(new Date(r.resolved_at))}`}
                      </p>
                      {r.admin_note && <p className="mt-1 break-words whitespace-pre-line text-fg-muted">{r.admin_note}</p>}
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pageCount={Math.ceil(data.total / PAGE_SIZE)}
            onPageChange={(p) => update({ page: p > 1 ? String(p) : null })}
            label="Report pages"
          />
        </div>
      )}
    </div>
  )
}
