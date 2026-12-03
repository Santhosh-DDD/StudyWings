import { BookOpen, FileQuestion, FileText, ListTree, Sparkles } from 'lucide-react'
import { useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { BookmarkButton } from '../components/BookmarkButton'
import { ErrorState } from '../components/ErrorState'
import { SubjectPractice } from '../components/practice/SubjectPractice'
import { PublicPage } from '../components/PublicPage'
import { ReportButton } from '../components/ReportModal'
import { ResourceCard } from '../components/ResourceCard'
import { Badge, buttonClasses, Card, EmptyState, Pagination, Skeleton, Tabs } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import {
  getSubjectDetail,
  listResources,
  listSyllabus,
  type ResourceType,
  type SubjectDetail as Subject,
  type SyllabusUnit,
} from '../services/browse'

const RESOURCE_PAGE_SIZE = 6

export default function SubjectDetail() {
  const { subjectId = '' } = useParams()
  const subject = useAsyncData(`pub-subject|${subjectId}`, () => getSubjectDetail(subjectId))

  if (subject.error) {
    return (
      <PublicPage title="Subject" breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: 'Subject' }]}>
        <ErrorState message={subject.error} onRetry={subject.reload} />
      </PublicPage>
    )
  }
  if (subject.loading) {
    return (
      <PublicPage title="Subject">
        <span className="sr-only" role="status">
          Loading subject…
        </span>
        <Skeleton className="h-5 w-72 max-w-full" />
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </PublicPage>
    )
  }
  if (!subject.data) {
    return (
      <PublicPage title="Subject not found" breadcrumb={[{ label: 'Departments', to: '/departments' }, { label: 'Not found' }]}>
        <EmptyState
          icon={<BookOpen />}
          title="Subject not found"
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

  return <SubjectView subject={subject.data} />
}

function SubjectView({ subject: s }: { subject: Subject }) {
  const syllabus = useAsyncData(`pub-syllabus|${s.id}`, () => listSyllabus(s.id))
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'practice' ? 'practice' : 'study'
  const deptName = s.department.name ?? s.department.code

  return (
    <PublicPage
      title={`${s.code} ${s.name}`}
      breadcrumb={[
        { label: 'Departments', to: '/departments' },
        { label: deptName, to: `/departments/${s.department.id}` },
        { label: `Semester ${s.semester.number}`, to: `/semesters/${s.semester.id}/subjects` },
        { label: s.code },
      ]}
    >
      {/* Subject header */}
      <Card padding="lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-sm font-semibold text-primary-700">{s.code}</p>
            <h1 className="mt-1 text-2xl font-semibold break-words text-fg sm:text-3xl">{s.name}</h1>
            <dl className="mt-3 flex flex-wrap gap-2 text-sm">
              <div>
                <dt className="sr-only">Department</dt>
                <dd>
                  <Badge tone="neutral">{deptName}</Badge>
                </dd>
              </div>
              <div>
                <dt className="sr-only">Regulation</dt>
                <dd>
                  <Badge tone="neutral">Regulation {s.regulation.code}</Badge>
                </dd>
              </div>
              <div>
                <dt className="sr-only">Semester</dt>
                <dd>
                  <Badge tone="neutral">Semester {s.semester.number}</Badge>
                </dd>
              </div>
              {s.credits !== null && (
                <div>
                  <dt className="sr-only">Credits</dt>
                  <dd>
                    <Badge tone="primary">{s.credits} credits</Badge>
                  </dd>
                </div>
              )}
            </dl>
            {s.description && <p className="mt-3 max-w-3xl text-fg-muted">{s.description}</p>}
          </div>
          <BookmarkButton target="subject" id={s.id} label={`${s.code} ${s.name}`} showText className="self-start border border-border px-3" />
        </div>
      </Card>

      <Tabs
        label="Subject sections"
        value={view}
        onChange={(id) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              if (id === 'practice') next.set('view', 'practice')
              else next.delete('view')
              return next
            },
            { replace: true },
          )
        }
        items={[
          {
            id: 'study',
            label: (
              <>
                <BookOpen className="size-4" aria-hidden="true" /> Syllabus & resources
              </>
            ),
            content: (
              <div className="space-y-8">
                <SyllabusSection subjectId={s.id} subjectLabel={`${s.code} ${s.name}`} units={syllabus.data} error={syllabus.error} onRetry={syllabus.reload} />
                <UnitResourcesSection units={syllabus.data} loading={syllabus.loading} />
              </div>
            ),
          },
          {
            id: 'practice',
            label: (
              <>
                <Sparkles className="size-4" aria-hidden="true" /> AI practice
              </>
            ),
            content: syllabus.error ? (
              <ErrorState message={syllabus.error} onRetry={syllabus.reload} />
            ) : (
              <SubjectPractice units={syllabus.data} />
            ),
          },
        ]}
      />
    </PublicPage>
  )
}

function SyllabusSection({
  subjectId,
  subjectLabel,
  units,
  error,
  onRetry,
}: {
  subjectId: string
  subjectLabel: string
  units: SyllabusUnit[] | undefined
  error: string | null
  onRetry: () => void
}) {
  const docs = useAsyncData(`pub-syllabus-docs|${subjectId}`, () =>
    listResources({ subjectId, type: 'syllabus', page: 1, pageSize: 4 }),
  )

  return (
    <section aria-labelledby="syllabus-heading" className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="syllabus-heading" className="text-xl font-semibold text-fg">
          Syllabus
        </h2>
        <ReportButton
          target="subject"
          targetId={subjectId}
          itemLabel={`Syllabus of ${subjectLabel}`}
          text="Report syllabus issue"
          className="self-start sm:self-auto"
        />
      </div>

      {docs.data && docs.data.rows.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {docs.data.rows.map((r) => (
            <li key={r.id}>
              <ResourceCard resource={r} />
            </li>
          ))}
        </ul>
      )}
      {docs.error && <ErrorState message={docs.error} onRetry={docs.reload} />}

      {error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : !units ? (
        <div className="space-y-3">
          <span className="sr-only" role="status">
            Loading syllabus…
          </span>
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : units.length === 0 ? (
        <EmptyState icon={<ListTree />} title="Syllabus not added yet" description="Units and topics for this subject will appear here." />
      ) : (
        <ol className="grid gap-3 lg:grid-cols-2">
          {units.map((u) => (
            <li key={u.id}>
              <Card padding="sm" className="h-full">
                <h3 className="font-semibold text-fg">
                  <span className="text-primary-700">Unit {u.unit_number}</span> · {u.title}
                </h3>
                {u.topics.length === 0 ? (
                  <p className="mt-2 text-sm text-fg-subtle">Topics not added yet.</p>
                ) : (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-fg-muted marker:text-fg-subtle">
                    {u.topics.map((t) => (
                      <li key={t.id}>{t.title}</li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Unit tabs, each with Notes / PYQs sub-tabs. Selection is kept in the URL (?unit=&type=&page=). */
function UnitResourcesSection({ units, loading }: { units: SyllabusUnit[] | undefined; loading: boolean }) {
  const [params, setParams] = useSearchParams()
  const unitParam = params.get('unit')
  const activeUnit = units?.find((u) => u.id === unitParam)?.id ?? units?.[0]?.id ?? ''
  const type: ResourceType = params.get('type') === 'pyq' ? 'pyq' : 'notes'
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)

  const update = useCallback(
    (changes: Record<string, string | null>) =>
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
      ),
    [setParams],
  )

  return (
    <section aria-labelledby="resources-heading" className="space-y-4">
      <h2 id="resources-heading" className="text-xl font-semibold text-fg">
        Notes and PYQs by unit
      </h2>
      {loading || !units ? (
        <Skeleton className="h-48" />
      ) : units.length === 0 ? (
        <EmptyState icon={<FileText />} title="No units yet" description="Resources are organised by unit once units are added." />
      ) : (
        <Tabs
          label="Units"
          value={activeUnit}
          onChange={(id) => update({ unit: id, page: null })}
          items={units.map((u) => ({
            id: u.id,
            label: `Unit ${u.unit_number}`,
            content: (
              <div className="space-y-3">
                <p className="text-sm text-fg-muted">{u.title}</p>
                <Tabs
                  label={`Unit ${u.unit_number} resource types`}
                  value={type}
                  onChange={(t) => update({ type: t === 'notes' ? null : t, page: null })}
                  items={[
                    {
                      id: 'notes',
                      label: (
                        <>
                          <FileText className="size-4" aria-hidden="true" /> Notes
                        </>
                      ),
                      content: <UnitResourceList unitId={u.id} type="notes" page={page} onPage={(p) => update({ page: p > 1 ? String(p) : null })} />,
                    },
                    {
                      id: 'pyq',
                      label: (
                        <>
                          <FileQuestion className="size-4" aria-hidden="true" /> PYQs
                        </>
                      ),
                      content: <UnitResourceList unitId={u.id} type="pyq" page={page} onPage={(p) => update({ page: p > 1 ? String(p) : null })} />,
                    },
                  ]}
                />
              </div>
            ),
          }))}
        />
      )}
    </section>
  )
}

function UnitResourceList({
  unitId,
  type,
  page,
  onPage,
}: {
  unitId: string
  type: ResourceType
  page: number
  onPage: (p: number) => void
}) {
  const list = useAsyncData(`pub-unit-res|${unitId}|${type}|${page}`, () =>
    listResources({ unitId, type, page, pageSize: RESOURCE_PAGE_SIZE }),
  )
  const data = list.data ?? list.previousData
  const label = type === 'pyq' ? 'previous-year question papers' : 'notes'

  if (list.error && !data) return <ErrorState message={list.error} onRetry={list.reload} />
  if (!data)
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <span className="sr-only" role="status">
          Loading {label}…
        </span>
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    )
  if (data.rows.length === 0)
    return (
      <EmptyState
        icon={type === 'pyq' ? <FileQuestion /> : <FileText />}
        title={`No ${label} yet`}
        description="Approved uploads for this unit will appear here."
      />
    )

  return (
    <div className="space-y-4">
      <ul className={`grid gap-3 md:grid-cols-2 ${list.loading ? 'opacity-60' : ''}`}>
        {data.rows.map((r) => (
          <li key={r.id}>
            <ResourceCard resource={r} />
          </li>
        ))}
      </ul>
      <Pagination page={page} pageCount={Math.ceil(data.total / RESOURCE_PAGE_SIZE)} onPageChange={onPage} label="Resource pages" />
    </div>
  )
}

