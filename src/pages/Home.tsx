import { ArrowRight, Building2, FileQuestion, FileText, ListChecks, Sparkles, TrendingUp } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CatalogFilters } from '../components/CatalogFilters'
import { ErrorState } from '../components/ErrorState'
import { HeroIllustration } from '../components/HeroIllustration'
import { SearchBar } from '../components/SearchBar'
import { Badge, Button, buttonClasses, Card, EmptyState, Skeleton } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import { homePathFor, useAuth } from '../hooks/useAuth'
import type { CatalogLevel, CatalogSelection } from '../hooks/useCatalogFilters'
import { listDepartments } from '../services/browse'
import { popularSubjects } from '../services/publicSite'

export default function Home() {
  const { session, role } = useAuth()

  useEffect(() => {
    document.title = 'StudyWings · Notes, PYQs and syllabus for engineering students'
  }, [])

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-20">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight text-balance text-fg sm:text-4xl lg:text-5xl">
              Everything You Need to Learn, All in One Place.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-fg-muted">
              StudyWings brings together notes, previous-year question papers and syllabus for engineering students —
              organised by department, semester, subject and unit, and reviewed before they are published.
            </p>
            <SearchBar size="lg" className="mt-6 max-w-xl" />
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Link to="/browse" className={buttonClasses('primary', 'lg')}>
                Browse resources
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              {session ? (
                <Link to={homePathFor(role)} className={buttonClasses('secondary', 'lg')}>
                  My dashboard
                </Link>
              ) : (
                <Link to="/register" className={buttonClasses('secondary', 'lg')}>
                  Create a free account
                </Link>
              )}
            </div>
          </div>
          <HeroIllustration className="mx-auto hidden w-full max-w-md sm:block" />
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6 lg:px-8">
        <DepartmentsSection />
        <SemesterJump />
        <PopularSection />
        <FeaturesSection />
      </div>
    </div>
  )
}

function SectionHeading({ id, title, description, action }: { id: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 id={id} className="text-2xl font-semibold text-fg">{title}</h2>
        {description && <p className="mt-1 text-fg-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}

function DepartmentsSection() {
  const depts = useAsyncData('home-depts', () => listDepartments(1, 6))
  return (
    <section aria-labelledby="home-departments">
      <SectionHeading
        id="home-departments"
        title="Departments"
        description="Start from your department."
        action={
          depts.data && depts.data.total > 6 ? (
            <Link to="/departments" className="focus-ring inline-flex min-h-11 items-center gap-1 rounded font-medium text-primary-700 hover:underline">
              All {depts.data.total} departments <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />
      {depts.error ? (
        <ErrorState message={depts.error} onRetry={depts.reload} />
      ) : !depts.data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : depts.data.rows.length === 0 ? (
        <EmptyState icon={<Building2 />} title="Departments are being set up" description="Check back soon." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {depts.data.rows.map((d) => (
            <li key={d.id}>
              <Link to={`/departments/${d.id}`} className="focus-ring block h-full rounded-card">
                <Card interactive className="flex h-full items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-600">
                    <Building2 className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-primary-700">{d.code}</p>
                    <p className="font-semibold break-words text-fg">{d.name}</p>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function SemesterJump() {
  const navigate = useNavigate()
  const [sel, setSel] = useState<CatalogSelection>({ department: '', regulation: '', semester: '', subject: '', unit: '' })
  function onChange(level: CatalogLevel, value: string) {
    setSel((s) => {
      const next = { ...s, [level]: value }
      if (level === 'department') {
        next.regulation = ''
        next.semester = ''
      }
      if (level === 'regulation') next.semester = ''
      return next
    })
  }
  return (
    <section aria-labelledby="home-semesters">
      <SectionHeading id="home-semesters" title="Semesters" description="Jump straight to the subjects of your semester." />
      <Card>
        <form
          className="flex flex-col gap-3 lg:flex-row lg:items-end"
          onSubmit={(e) => {
            e.preventDefault()
            if (sel.semester) navigate(`/semesters/${sel.semester}/subjects`)
          }}
        >
          <div className="flex-1">
            <CatalogFilters depth={3} selection={sel} onChange={onChange} />
          </div>
          <Button type="submit" disabled={!sel.semester} className="lg:mb-0.5">
            View subjects
          </Button>
        </form>
      </Card>
    </section>
  )
}

function PopularSection() {
  const popular = useAsyncData('home-popular', () => popularSubjects(6))
  return (
    <section aria-labelledby="home-popular">
      <SectionHeading id="home-popular" title="Popular subjects" description="Based on what students have opened in the last 60 days." />
      {popular.error ? (
        <ErrorState message={popular.error} onRetry={popular.reload} />
      ) : !popular.data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : popular.data.length === 0 ? (
        <EmptyState
          icon={<TrendingUp />}
          title="Not enough activity yet"
          description="Popular subjects will appear here as students start reading resources."
        />
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {popular.data.map((s, i) => (
            <li key={s.subject_id}>
              <Link to={`/subjects/${s.subject_id}`} className="focus-ring block h-full rounded-card">
                <Card interactive padding="sm" className="flex h-full items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-sm font-semibold text-primary-700">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-fg">{s.subject_name}</p>
                    <p className="text-sm text-fg-muted">
                      <span className="font-mono">{s.subject_code}</span> · {s.department_code}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-fg-subtle">
                    {s.viewer_count} {s.viewer_count === 1 ? 'reader' : 'readers'}
                  </span>
                </Card>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

const FEATURES: { icon: ReactNode; title: string; body: string; to?: string; soon?: boolean }[] = [
  {
    icon: <FileText />,
    title: 'Unit-wise notes',
    body: 'Notes organised by subject and unit, so you can revise exactly what your syllabus covers.',
    to: '/browse?type=notes',
  },
  {
    icon: <FileQuestion />,
    title: 'Previous-year questions',
    body: 'Past question papers grouped by unit to help you spot patterns and practise.',
    to: '/browse?type=pyq',
  },
  {
    icon: <ListChecks />,
    title: 'Syllabus at a glance',
    body: 'Every subject’s units and topics in one place, with the official syllabus document when available.',
    to: '/departments',
  },
  {
    icon: <Sparkles />,
    title: 'AI practice questions',
    body: 'Practice questions generated only from your subject’s real unit topics.',
    to: '/practice',
  },
]

function FeaturesSection() {
  return (
    <section aria-labelledby="home-features">
      <SectionHeading id="home-features" title="Why StudyWings" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => {
          const inner = (
            <Card interactive={!!f.to} className="h-full">
              <div className="flex size-11 items-center justify-center rounded-control bg-primary-50 text-primary-600 [&>svg]:size-5" aria-hidden="true">
                {f.icon}
              </div>
              <h3 className="mt-3 flex flex-wrap items-center gap-2 font-semibold text-fg">
                {f.title}
                {f.soon && <Badge tone="info">Coming soon</Badge>}
              </h3>
              <p className="mt-1 text-sm text-fg-muted">{f.body}</p>
            </Card>
          )
          return (
            <li key={f.title}>
              {f.to ? (
                <Link to={f.to} className="focus-ring block h-full rounded-card">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
