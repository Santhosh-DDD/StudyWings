import { CalendarRange, GraduationCap, Search } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { PublicPage } from '../components/PublicPage'
import { Badge, buttonClasses, Card, EmptyState, Skeleton } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import { getDepartment, listRegulationsWithSemesters } from '../services/browse'

export default function DepartmentDetail() {
  const { departmentId = '' } = useParams()
  const dept = useAsyncData(`pub-dept|${departmentId}`, () => getDepartment(departmentId))
  const regs = useAsyncData(`pub-dept-regs|${departmentId}`, () => listRegulationsWithSemesters(departmentId), {
    enabled: !!dept.data,
  })

  if (dept.error) {
    return (
      <PublicPage title="Department" breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: 'Department' }]}>
        <ErrorState message={dept.error} onRetry={dept.reload} />
      </PublicPage>
    )
  }

  if (dept.loading) {
    return (
      <PublicPage title="Department">
        <span className="sr-only" role="status">
          Loading department…
        </span>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-9 w-80 max-w-full" />
        <Skeleton className="h-40" />
      </PublicPage>
    )
  }

  if (!dept.data) {
    return (
      <PublicPage title="Department not found" breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: 'Not found' }]}>
        <EmptyState
          icon={<GraduationCap />}
          title="Department not found"
          description="It may have been removed, or the link is incorrect."
          action={
            <Link to="/departments" className={buttonClasses('primary')}>
              All departments
            </Link>
          }
        />
      </PublicPage>
    )
  }

  const d = dept.data

  let body
  if (regs.error) body = <ErrorState message={regs.error} onRetry={regs.reload} />
  else if (!regs.data)
    body = (
      <div className="space-y-4">
        <span className="sr-only" role="status">
          Loading regulations…
        </span>
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    )
  else if (regs.data.length === 0)
    body = (
      <EmptyState
        icon={<GraduationCap />}
        title="No regulations yet"
        description="Regulations and semesters for this department have not been added yet."
      />
    )
  else
    body = (
      <ul className="space-y-4">
        {regs.data.map((r) => (
          <li key={r.id}>
            <Card>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-fg">
                  <span className="font-mono">{r.code}</span>
                  {r.name && <span className="font-normal text-fg-muted"> — {r.name}</span>}
                </h2>
                {r.effective_year && <Badge tone="neutral">From {r.effective_year}</Badge>}
              </div>
              {r.semesters.length === 0 ? (
                <p className="mt-3 text-sm text-fg-muted">No semesters added yet.</p>
              ) : (
                <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {r.semesters.map((s) => (
                    <li key={s.id}>
                      <Link
                        to={`/semesters/${s.id}/subjects`}
                        className="focus-ring flex min-h-11 items-center justify-center gap-2 rounded-control border border-border bg-surface px-3 text-sm font-medium text-fg hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                      >
                        <CalendarRange className="size-4 text-fg-subtle" aria-hidden="true" />
                        Semester {s.number}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </li>
        ))}
      </ul>
    )

  return (
    <PublicPage
      title={d.name}
      breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: d.name }]}
      heading={d.name}
      description={
        <>
          <span className="font-mono text-sm font-semibold text-primary-700">{d.code}</span>
          {d.description && <p className="mt-1 max-w-3xl">{d.description}</p>}
        </>
      }
      actions={
        <Link to={`/browse?department=${d.id}`} className={buttonClasses('secondary')}>
          <Search className="size-4" aria-hidden="true" />
          Browse resources
        </Link>
      }
    >
      <section aria-labelledby="regulations-heading" className="space-y-3">
        <h2 id="regulations-heading" className="sr-only">
          Regulations and semesters
        </h2>
        {body}
      </section>
    </PublicPage>
  )
}
