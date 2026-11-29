import { BookOpen, CalendarRange, ChevronRight, Search } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { PublicPage } from '../components/PublicPage'
import { buttonClasses, Card, EmptyState, Pagination, Skeleton } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import { useCatalogFilters } from '../hooks/useCatalogFilters'
import { getSemesterContext, listSemesterSubjects } from '../services/browse'

const PAGE_SIZE = 24

export default function SemesterSubjects() {
  const { semesterId = '' } = useParams()
  const { page, setPage } = useCatalogFilters()
  const ctx = useAsyncData(`pub-sem|${semesterId}`, () => getSemesterContext(semesterId))
  const subjects = useAsyncData(
    `pub-sem-subjects|${semesterId}|${page}`,
    () => listSemesterSubjects(semesterId, page, PAGE_SIZE),
    { enabled: !!ctx.data },
  )

  if (ctx.error) {
    return (
      <PublicPage title="Semester" breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: 'Semester' }]}>
        <ErrorState message={ctx.error} onRetry={ctx.reload} />
      </PublicPage>
    )
  }
  if (ctx.loading) {
    return (
      <PublicPage title="Semester">
        <span className="sr-only" role="status">
          Loading semester…
        </span>
        <Skeleton className="h-5 w-64 max-w-full" />
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-40" />
      </PublicPage>
    )
  }
  if (!ctx.data) {
    return (
      <PublicPage title="Semester not found" breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: 'Not found' }]}>
        <EmptyState
          icon={<CalendarRange />}
          title="Semester not found"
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

  const c = ctx.data
  const data = subjects.data ?? subjects.previousData

  let body
  if (subjects.error && !data) body = <ErrorState message={subjects.error} onRetry={subjects.reload} />
  else if (!data)
    body = (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <span className="sr-only" role="status">
          Loading subjects…
        </span>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    )
  else if (data.rows.length === 0)
    body = (
      <EmptyState
        icon={<BookOpen />}
        title="No subjects yet"
        description="Subjects for this semester have not been added yet."
      />
    )
  else
    body = (
      <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${subjects.loading ? 'opacity-60' : ''}`}>
        {data.rows.map((s) => (
          <li key={s.id}>
            <Link to={`/subjects/${s.id}`} className="focus-ring block h-full rounded-card">
              <Card interactive className="flex h-full items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-semibold text-primary-700">{s.code}</p>
                  <h2 className="font-semibold break-words text-fg">{s.name}</h2>
                  {s.credits !== null && <p className="mt-1 text-sm text-fg-muted">{s.credits} credits</p>}
                </div>
                <ChevronRight className="mt-1 size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    )

  const deptName = c.department.name ?? c.department.code

  return (
    <PublicPage
      title={`Semester ${c.number} · ${c.regulation.code}`}
      breadcrumb={[
        { label: 'Departments', to: '/departments' },
        { label: deptName, to: `/departments/${c.department.id}` },
        { label: c.regulation.code, to: `/departments/${c.department.id}` },
        { label: `Semester ${c.number}` },
      ]}
      heading={`Semester ${c.number}`}
      description={`${deptName} · Regulation ${c.regulation.code}`}
      actions={
        <Link
          to={`/browse?department=${c.department.id}&regulation=${c.regulation.id}&semester=${c.id}`}
          className={buttonClasses('secondary')}
        >
          <Search className="size-4" aria-hidden="true" />
          Browse resources
        </Link>
      }
    >
      {body}
      {data && (
        <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onPageChange={setPage} label="Subject pages" />
      )}
    </PublicPage>
  )
}
