import { Clock, FileText, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookmarkButton } from '../../components/BookmarkButton'
import { ErrorState } from '../../components/ErrorState'
import { Badge, Button, buttonClasses, ConfirmDialog, EmptyState, Skeleton, useToast, type BadgeTone } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { RESOURCE_TYPE_LABELS, type ResourceType } from '../../services/browse'
import { clearRecentlyViewed, listRecentlyViewed } from '../../services/student'

const typeTone: Record<ResourceType, BadgeTone> = { notes: 'primary', pyq: 'info', syllabus: 'neutral' }
const viewedFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** The latest 20 resources the user opened (the server keeps only 20). */
export default function RecentlyViewed() {
  const { toast } = useToast()
  const list = useAsyncData('recent-all', () => listRecentlyViewed(20))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [clearing, setClearing] = useState(false)

  useEffect(() => {
    document.title = 'Recently viewed · StudyWings'
  }, [])

  async function handleClear() {
    setClearing(true)
    try {
      await clearRecentlyViewed()
      toast({ tone: 'success', title: 'History cleared' })
      setConfirmOpen(false)
      list.reload()
    } catch (err) {
      toast({ tone: 'error', title: 'Could not clear history', description: err instanceof Error ? err.message : undefined })
    } finally {
      setClearing(false)
    }
  }

  const hasItems = !!list.data && list.data.length > 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-fg">Recently viewed</h1>
          <p className="mt-1 text-fg-muted">Your last 20 opened resources, newest first.</p>
        </div>
        {hasItems && (
          <Button variant="secondary" onClick={() => setConfirmOpen(true)} className="w-full sm:w-auto">
            <Trash2 className="size-4" aria-hidden="true" />
            Clear history
          </Button>
        )}
      </div>

      {list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <div className="space-y-2">
          <span className="sr-only" role="status">
            Loading recently viewed resources…
          </span>
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : list.data.length === 0 ? (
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
          {list.data.map((item) => (
            <li key={item.resource.id} className="flex items-center gap-2 pr-2">
              <Link
                to={`/resource/${item.resource.id}`}
                className="focus-ring flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-surface-muted"
              >
                <FileText className="size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">{item.resource.title}</p>
                  <p className="truncate text-sm text-fg-muted">
                    {item.resource.subject.code} — {item.resource.subject.name}
                  </p>
                  <time dateTime={item.viewedAt} className="text-xs text-fg-subtle">
                    Viewed {viewedFormat.format(new Date(item.viewedAt))}
                  </time>
                </div>
                <Badge tone={typeTone[item.resource.resource_type]} className="shrink-0">
                  {RESOURCE_TYPE_LABELS[item.resource.resource_type]}
                </Badge>
              </Link>
              <BookmarkButton target="resource" id={item.resource.id} label={item.resource.title} className="shrink-0" />
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Clear viewing history?"
        message="This removes all resources from your recently viewed list. Your bookmarks are not affected."
        confirmLabel="Clear history"
        loading={clearing}
        onConfirm={() => void handleClear()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  )
}
