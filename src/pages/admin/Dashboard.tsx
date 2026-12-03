import { CheckSquare, FileStack, Flag, History, ShieldCheck, Sparkles, UserPlus, Users } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../../components/ErrorState'
import { Card, CardHeader, EmptyState, Skeleton } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { getAdminStats, listRecentAudit } from '../../services/admin'

const timeFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function describeAction(action: string, entityType: string): string {
  const pretty = action.replace(/[._]/g, ' ')
  return `${pretty.charAt(0).toUpperCase()}${pretty.slice(1)} · ${entityType.replace(/_/g, ' ')}`
}

export default function AdminDashboard() {
  const stats = useAsyncData('admin-stats', getAdminStats)
  const audit = useAsyncData('admin-audit', () => listRecentAudit(10))
  const s = stats.data

  useEffect(() => {
    document.title = 'Admin overview · StudyWings'
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Admin overview</h1>
        <p className="mt-1 text-fg-muted">Live counts from the StudyWings database.</p>
      </div>

      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Statistics
        </h2>
        {stats.error ? (
          <ErrorState message={stats.error} onRetry={stats.reload} />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Pending submissions" value={s?.submissions_by_status.pending} icon={<CheckSquare />} to="/admin/approvals" tone="text-warning-700 bg-warning-50" />
            <Stat label="Contributor requests" value={s?.pending_contributor_requests} icon={<UserPlus />} to="/admin/users?request=pending" tone="text-warning-700 bg-warning-50" />
            <Stat label="Open reports" value={s?.open_reports} icon={<Flag />} to="/admin/reports" tone="text-danger-700 bg-danger-50" />
            <Stat label="Published resources" value={s?.resources.published} icon={<FileStack />} to="/admin/resources" />
            <Stat label="Students" value={s?.users_by_role.student} icon={<Users />} to="/admin/users?role=student" />
            <Stat label="Contributors" value={s?.users_by_role.contributor} icon={<Users />} to="/admin/users?role=contributor" />
            <Stat label="Admins" value={s?.users_by_role.admin} icon={<ShieldCheck />} to="/admin/users?role=admin" />
            <Stat label="AI calls today" value={s?.ai_calls_today} icon={<Sparkles />} to="/admin/ai-usage" tone="text-info-700 bg-info-50" />
          </div>
        )}
        {s && (
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-fg-muted">
            <div className="flex gap-1">
              <dt>Approved submissions:</dt>
              <dd className="font-medium text-fg tabular-nums">{s.submissions_by_status.approved}</dd>
            </div>
            <div className="flex gap-1">
              <dt>Rejected submissions:</dt>
              <dd className="font-medium text-fg tabular-nums">{s.submissions_by_status.rejected}</dd>
            </div>
            <div className="flex gap-1">
              <dt>Deleted resources:</dt>
              <dd className="font-medium text-fg tabular-nums">{s.resources.deleted}</dd>
            </div>
            <div className="flex gap-1">
              <dt>Inactive accounts:</dt>
              <dd className="font-medium text-fg tabular-nums">{s.users_by_role.inactive}</dd>
            </div>
            <div className="flex gap-1">
              <dt>AI calls (7 days):</dt>
              <dd className="font-medium text-fg tabular-nums">{s.ai_calls_7d}</dd>
            </div>
          </dl>
        )}
      </section>

      <Card>
        <CardHeader title="Recent admin activity" description="The latest entries in the audit log." />
        {audit.error ? (
          <ErrorState message={audit.error} onRetry={audit.reload} />
        ) : !audit.data ? (
          <div className="space-y-2">
            <span className="sr-only" role="status">
              Loading activity…
            </span>
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : audit.data.length === 0 ? (
          <EmptyState icon={<History />} title="No admin activity yet" description="Approvals, catalog edits and role changes will appear here." />
        ) : (
          <ul className="divide-y divide-border">
            {audit.data.map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="truncate font-medium text-fg">{describeAction(a.action, a.entityType)}</p>
                  <p className="truncate text-sm text-fg-muted">by {a.actorName ?? 'system'}</p>
                </div>
                <time dateTime={a.createdAt} className="shrink-0 text-sm text-fg-subtle">
                  {timeFormat.format(new Date(a.createdAt))}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Stat({
  label,
  value,
  icon,
  to,
  tone = 'text-primary-700 bg-primary-50',
}: {
  label: string
  value: number | undefined
  icon: ReactNode
  to?: string
  tone?: string
}) {
  const body = (
    <Card interactive={!!to} padding="sm" className="flex h-full items-center gap-3">
      <div className={`flex size-10 shrink-0 items-center justify-center rounded-control [&>svg]:size-5 ${tone}`} aria-hidden="true">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-fg-muted">{label}</p>
        {value === undefined ? <Skeleton className="mt-1 h-6 w-10" /> : <p className="text-2xl font-semibold text-fg tabular-nums">{value}</p>}
      </div>
    </Card>
  )
  return to ? (
    <Link to={to} className="focus-ring block h-full rounded-card">
      {body}
    </Link>
  ) : (
    body
  )
}
