import { Bookmark, BookOpen, FileQuestion, FileText, ListChecks, Sparkles } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookmarkButton } from '../../components/BookmarkButton'
import { ErrorState } from '../../components/ErrorState'
import { QuestionCard } from '../../components/practice/QuestionCard'
import { ResourceCard } from '../../components/ResourceCard'
import { buttonClasses, Card, EmptyState, Pagination, Skeleton, Tabs } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useBookmarks } from '../../hooks/useBookmark'
import type { ResourceType } from '../../services/browse'
import {
  listBookmarkedQuestions,
  listBookmarkedResources,
  listBookmarkedSubjects,
} from '../../services/bookmarks'

const PAGE_SIZE = 10
const TABS = ['subjects', 'notes', 'pyq', 'syllabus', 'questions'] as const
type Tab = (typeof TABS)[number]

export default function Bookmarks() {
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab: Tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as Tab) : 'subjects'
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)

  useEffect(() => {
    document.title = 'Bookmarks · StudyWings'
  }, [])

  function update(next: { tab?: Tab; page?: number }) {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (next.tab !== undefined) {
          if (next.tab === 'subjects') p.delete('tab')
          else p.set('tab', next.tab)
          p.delete('page')
        }
        if (next.page !== undefined) {
          if (next.page > 1) p.set('page', String(next.page))
          else p.delete('page')
        }
        return p
      },
      { replace: true },
    )
  }

  const onPage = (p: number) => update({ page: p })
  const icon = (node: ReactNode) => <span className="[&>svg]:size-4" aria-hidden="true">{node}</span>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Bookmarks</h1>
        <p className="mt-1 text-fg-muted">Subjects, resources and practice questions you saved.</p>
      </div>
      <Tabs
        label="Bookmark types"
        value={tab}
        onChange={(id) => update({ tab: id as Tab })}
        items={[
          { id: 'subjects', label: <>{icon(<BookOpen />)} Subjects</>, content: <SubjectsTab page={page} onPage={onPage} /> },
          { id: 'notes', label: <>{icon(<FileText />)} Notes</>, content: <ResourcesTab type="notes" page={page} onPage={onPage} /> },
          { id: 'pyq', label: <>{icon(<FileQuestion />)} PYQs</>, content: <ResourcesTab type="pyq" page={page} onPage={onPage} /> },
          { id: 'syllabus', label: <>{icon(<ListChecks />)} Syllabus</>, content: <ResourcesTab type="syllabus" page={page} onPage={onPage} /> },
          { id: 'questions', label: <>{icon(<Sparkles />)} Questions</>, content: <QuestionsTab page={page} onPage={onPage} /> },
        ]}
      />
    </div>
  )
}

interface TabProps {
  page: number
  onPage: (p: number) => void
}

function Loading({ label }: { label: string }) {
  return (
    <div className="space-y-3">
      <span className="sr-only" role="status">
        Loading {label}…
      </span>
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </div>
  )
}

function Empty({ title, description, to, cta }: { title: string; description: string; to: string; cta: string }) {
  return (
    <EmptyState
      icon={<Bookmark />}
      title={title}
      description={description}
      action={
        <Link to={to} className={buttonClasses('primary')}>
          {cta}
        </Link>
      }
    />
  )
}

function SubjectsTab({ page, onPage }: TabProps) {
  const { isBookmarked } = useBookmarks()
  const list = useAsyncData(`bm-subjects|${page}`, () => listBookmarkedSubjects(page, PAGE_SIZE))
  const data = list.data ?? list.previousData
  if (list.error && !data) return <ErrorState message={list.error} onRetry={list.reload} />
  if (!data) return <Loading label="bookmarked subjects" />
  // Items unbookmarked on this page disappear at once (and come back if the change fails).
  const rows = data.rows.filter((r) => isBookmarked('subject', r.subject.id))
  if (rows.length === 0 && page === 1)
    return <Empty title="No bookmarked subjects" description="Bookmark a subject from its page to find it here." to="/departments" cta="Browse departments" />

  return (
    <div className="space-y-4">
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map(({ subject: s }) => (
          <li key={s.id}>
            <Card padding="sm" className="flex items-center gap-3">
              <Link to={`/subjects/${s.id}`} className="focus-ring min-w-0 flex-1 rounded">
                <p className="font-mono text-sm font-semibold text-primary-700">{s.code}</p>
                <p className="truncate font-medium text-fg">{s.name}</p>
                <p className="text-sm text-fg-muted">Semester {s.semesterNumber}</p>
              </Link>
              <BookmarkButton target="subject" id={s.id} label={`${s.code} ${s.name}`} className="shrink-0" />
            </Card>
          </li>
        ))}
      </ul>
      <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onPageChange={onPage} label="Bookmarked subject pages" />
    </div>
  )
}

const RESOURCE_EMPTY: Record<ResourceType, string> = {
  notes: 'No bookmarked notes',
  pyq: 'No bookmarked PYQs',
  syllabus: 'No bookmarked syllabus documents',
}

function ResourcesTab({ type, page, onPage }: TabProps & { type: ResourceType }) {
  const { isBookmarked } = useBookmarks()
  const list = useAsyncData(`bm-res|${type}|${page}`, () => listBookmarkedResources(type, page, PAGE_SIZE))
  const data = list.data ?? list.previousData
  if (list.error && !data) return <ErrorState message={list.error} onRetry={list.reload} />
  if (!data) return <Loading label="bookmarked resources" />
  const rows = data.rows.filter((r) => isBookmarked('resource', r.id))
  if (rows.length === 0 && page === 1)
    return (
      <Empty
        title={RESOURCE_EMPTY[type]}
        description="Use the bookmark icon on a resource card to save it here."
        to={`/browse?type=${type}`}
        cta="Browse resources"
      />
    )

  return (
    <div className="space-y-4">
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((r) => (
          <li key={r.id}>
            <ResourceCard resource={r} showSubject />
          </li>
        ))}
      </ul>
      <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onPageChange={onPage} label="Bookmarked resource pages" />
    </div>
  )
}

function QuestionsTab({ page, onPage }: TabProps) {
  const { isBookmarked } = useBookmarks()
  const list = useAsyncData(`bm-questions|${page}`, () => listBookmarkedQuestions(page, PAGE_SIZE))
  const data = list.data ?? list.previousData
  if (list.error && !data) return <ErrorState message={list.error} onRetry={list.reload} />
  if (!data) return <Loading label="bookmarked questions" />
  const rows = data.rows.filter((r) => isBookmarked('practice_question', r.question.id))
  if (rows.length === 0 && page === 1)
    return <Empty title="No bookmarked questions" description="Bookmark AI practice questions to revise them later." to="/practice" cta="Go to AI practice" />

  return (
    <div className="space-y-4">
      <ol className="space-y-4">
        {rows.map((r, i) => (
          <li key={r.question.id} className="space-y-1">
            <p className="text-sm text-fg-muted">
              <Link to={`/subjects/${r.subject.id}`} className="focus-ring rounded font-medium text-primary-700 hover:underline">
                {r.subject.code}
              </Link>{' '}
              · {r.unitLabel}
            </p>
            <QuestionCard question={r.question} index={(page - 1) * PAGE_SIZE + i + 1} />
          </li>
        ))}
      </ol>
      <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onPageChange={onPage} label="Bookmarked question pages" />
    </div>
  )
}
