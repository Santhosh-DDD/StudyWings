import { ArrowRight, Building2, Clock, FileText, FolderUp, Search, ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CatalogFilters } from '../../components/CatalogFilters'
import ContributorRequestNotice from '../../components/ContributorRequestNotice'
import { ErrorState } from '../../components/ErrorState'
import { Badge, Button, buttonClasses, Card, CardHeader, EmptyState, Skeleton, type BadgeTone } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { CATALOG_LEVELS, type CatalogLevel, type CatalogSelection } from '../../hooks/useCatalogFilters'
import { RESOURCE_TYPE_LABELS, type ResourceType } from '../../services/browse'
import { listRecentlyViewed } from '../../services/student'

const RECENT_LIMIT = 8
const SEMESTER_KEY = 'studywings:dashboard-semester'
const EMPTY_SELECTION: CatalogSelection = { department: '', regulation: '', semester: '', subject: '', unit: '' }
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const typeTone: Record<ResourceType, BadgeTone> = { notes: 'primary', pyq: 'info', syllabus: 'neutral' }
const viewedFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function StudentDashboard() {
  const { profile, user, role } = useAuth()

  useEffect(() => {
    document.title = 'Dashboard · StudyWings'
  }, [])

  const firstName = profile?.full_name?.trim().split(/\s+/)[0]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-fg">{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</h1>
          <p className="mt-1 text-fg-muted">Pick up where you left off or jump to your semester's subjects.</p>
        </div>
        <Link to="/browse" className={buttonClasses('primary', 'md', false, 'w-full sm:w-auto')}>
          <Search className="size-4" aria-hidden="true" />
          Browse resources
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <SemesterQuickLinks />
          <RecentlyViewed />
        </div>

        <Card className="h-fit space-y-4">
          <CardHeader
            title="Your profile"
            actions={
              <Link to="/profile" className="focus-ring inline-flex min-h-11 items-center rounded text-sm font-medium text-primary-700 hover:underline">
                Edit
              </Link>
            }
          />
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700" aria-hidden="true">
              <UserRound className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium text-fg">{profile?.full_name || 'Name not set'}</p>
              <p className="truncate text-sm text-fg-muted">{user?.email}</p>
            </div>
          </div>
          <div>
            <Badge tone={role === 'admin' ? 'danger' : role === 'contributor' ? 'success' : 'primary'} className="capitalize">
              {role}
            </Badge>
          </div>
          {role === 'contributor' && (
            <Link to="/contributor" className={buttonClasses('secondary', 'md', true)}>
              <FolderUp className="size-4" aria-hidden="true" />
              Contributor dashboard
            </Link>
          )}
          {role === 'admin' && (
            <Link to="/admin/approvals" className={buttonClasses('secondary', 'md', true)}>
              <ShieldCheck className="size-4" aria-hidden="true" />
              Admin: pending approvals
            </Link>
          )}
          <ContributorRequestNotice />
        </Card>
      </div>
    </div>
  )
}

function readSavedSelection(): CatalogSelection {
  try {
    const raw = window.localStorage.getItem(SEMESTER_KEY)
    if (!raw) return EMPTY_SELECTION
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return EMPTY_SELECTION
    const rec = parsed as Record<string, unknown>
    const out = { ...EMPTY_SELECTION }
    for (const level of ['department', 'regulation', 'semester'] as const) {
      const v = rec[level]
      if (typeof v !== 'string' || !UUID_RE.test(v)) return { ...out }
      out[level] = v
    }
    return out
  } catch {
    return EMPTY_SELECTION
  }
}

function saveSelection(sel: CatalogSelection) {
  try {
    window.localStorage.setItem(
      SEMESTER_KEY,
      JSON.stringify({ department: sel.department, regulation: sel.regulation, semester: sel.semester }),
    )
  } catch {
    // Storage unavailable (private mode): the picker still works for this visit.
  }
}

/** Department > regulation > semester picker that opens the semester's subject list. */
function SemesterQuickLinks() {
  const navigate = useNavigate()
  const [selection, setSelection] = useState<CatalogSelection>(readSavedSelection)

  function handleChange(level: CatalogLevel, value: string) {
    setSelection((prev) => {
      const next = { ...prev, [level]: value }
      for (const deeper of CATALOG_LEVELS.slice(CATALOG_LEVELS.indexOf(level) + 1)) next[deeper] = ''
      return next
    })
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!selection.semester) return
    saveSelection(selection)
    navigate(`/semesters/${selection.semester}/subjects`)
  }

  return (
    <Card>
      <CardHeader title="Go to your semester" description="Choose your department, regulation and semester to see its subjects." />
      <form onSubmit={handleSubmit} className="@container space-y-4">
        <CatalogFilters depth={3} selection={selection} onChange={handleChange} gridClassName="grid gap-3 @2xl:grid-cols-3" />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button type="submit" disabled={!selection.semester} className="w-full sm:w-auto">
            View semester subjects
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
          <Link to="/departments" className={buttonClasses('ghost', 'md', false, 'w-full sm:w-auto')}>
            <Building2 className="size-4" aria-hidden="true" />
            All departments
          </Link>
        </div>
      </form>
    </Card>
  )
}

function RecentlyViewed() {
  const recent = useAsyncData('student-recent', () => listRecentlyViewed(RECENT_LIMIT))

  return (
    <section aria-labelledby="recent-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="recent-heading" className="text-lg font-semibold text-fg">
          Recently viewed
        </h2>
        {recent.data && recent.data.length > 0 && (
          <Link to="/recent" className="focus-ring inline-flex min-h-11 items-center rounded text-sm font-medium text-primary-700 hover:underline">
            View all
          </Link>
        )}
      </div>
      {recent.error ? (
        <ErrorState message={recent.error} onRetry={recent.reload} />
      ) : !recent.data ? (
        <div className="space-y-2">
          <span className="sr-only" role="status">
            Loading recently viewed resources…
          </span>
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : recent.data.length === 0 ? (
        <EmptyState
          icon={<Clock />}
          title="Nothing viewed yet"
          description="Resources you open will appear here so you can return to them quickly."
          action={
            <Link to="/browse" className={buttonClasses('primary')}>
              Browse resources
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
          {recent.data.map((item) => (
            <li key={item.resource.id}>
              <Link
                to={`/resource/${item.resource.id}`}
                className="focus-ring flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-muted"
              >
                <FileText className="size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{item.resource.title}</p>
                  <p className="truncate text-sm text-fg-muted">
                    {item.resource.subject.code} — {item.resource.subject.name}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={typeTone[item.resource.resource_type]}>{RESOURCE_TYPE_LABELS[item.resource.resource_type]}</Badge>
                  <time dateTime={item.viewedAt} className="hidden text-xs text-fg-subtle sm:block">
                    {viewedFormat.format(new Date(item.viewedAt))}
                  </time>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
