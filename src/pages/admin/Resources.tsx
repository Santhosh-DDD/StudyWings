import { CheckCircle2, Download, ExternalLink, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CrudTable } from '../../components/admin/CrudTable'
import { ErrorState } from '../../components/ErrorState'
import { Badge, Button, Card, CardHeader, ConfirmDialog, Skeleton, Tabs, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import {
  deleteOrphanFile,
  getReconciliationReport,
  listAdminResources,
  restoreResource,
  setResourceDownload,
  softDeleteResource,
  type AdminResource,
  type ReconciliationItem,
} from '../../services/approvals'
import { RESOURCE_TYPE_LABELS } from '../../services/browse'

const PAGE_SIZE = 10
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export default function Resources() {
  const { page, query, setPage, setQuery } = useCatalogFilters()
  const [params, setParams] = useSearchParams()
  const view: 'active' | 'deleted' = params.get('view') === 'deleted' ? 'deleted' : 'active'
  const { toast } = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)

  const list = useAsyncData(`admin-res|${view}|${page}|${query}`, () => listAdminResources(view, page, PAGE_SIZE, query))
  const rows = list.data?.rows ?? list.previousData?.rows

  const del = useConfirmDelete<AdminResource>({
    remove: (r) => softDeleteResource(r.id),
    title: (r) => `Remove “${r.title}”?`,
    message: () =>
      'Students will no longer see this resource. The file is kept, so you can restore it from the Deleted tab.',
    successMessage: () => 'Resource removed',
    onDeleted: () => (rows?.length === 1 && page > 1 ? setPage(page - 1) : list.reload()),
  })

  async function run(id: string, action: () => Promise<void>, success: string) {
    if (busyId) return
    setBusyId(id)
    try {
      await action()
      toast({ tone: 'success', title: success })
      list.reload()
    } catch (err) {
      toast({ tone: 'error', title: 'Action failed', description: err instanceof Error ? err.message : undefined })
    } finally {
      setBusyId(null)
    }
  }

  const table = (
    <CrudTable<AdminResource>
      title={view === 'active' ? 'Published resources' : 'Deleted resources'}
      itemLabel="resource"
      rowLabel={(r) => r.title}
      columns={[
        {
          key: 'title',
          header: 'Title',
          cell: (r) => (
            <div className="min-w-0">
              <p className="font-medium break-words">{r.title}</p>
              <p className="text-xs text-fg-subtle">
                <span className="font-mono">{r.subject.code}</span> · {RESOURCE_TYPE_LABELS[r.resource_type]}
              </p>
            </div>
          ),
        },
        {
          key: 'download',
          header: 'Download',
          cell: (r) => (r.allow_download ? <Badge tone="success">Allowed</Badge> : <Badge tone="warning">View only</Badge>),
        },
        {
          key: 'date',
          header: view === 'active' ? 'Published' : 'Deleted',
          cell: (r) => dateFormat.format(new Date((view === 'active' ? r.published_at : r.deleted_at) ?? r.published_at)),
        },
      ]}
      rows={rows}
      total={list.data?.total ?? list.previousData?.total ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      onPageChange={setPage}
      loading={list.loading}
      error={list.error}
      onRetry={list.reload}
      search={{ value: query, onChange: setQuery, placeholder: 'Search by title' }}
      onDelete={view === 'active' ? del.request : undefined}
      rowActions={(r) =>
        view === 'active' ? (
          <>
            <Link
              to={`/resource/${r.id}`}
              className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-control px-3 text-sm font-medium text-fg-muted hover:bg-surface-sunken hover:text-fg"
              aria-label={`Open ${r.title}`}
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Open</span>
            </Link>
            <Button
              variant="ghost"
              onClick={() =>
                void run(r.id, () => setResourceDownload(r.id, !r.allow_download), r.allow_download ? 'Downloads turned off' : 'Downloads turned on')
              }
              loading={busyId === r.id}
              disabled={busyId !== null}
              aria-label={r.allow_download ? `Turn off downloads for ${r.title}` : `Allow downloads for ${r.title}`}
              leftIcon={<Download className="size-4" aria-hidden="true" />}
            >
              <span className="sr-only sm:not-sr-only">{r.allow_download ? 'View only' : 'Allow download'}</span>
            </Button>
          </>
        ) : (
          <Button
            variant="secondary"
            onClick={() => void run(r.id, () => restoreResource(r.id), 'Resource restored')}
            loading={busyId === r.id}
            disabled={busyId !== null}
            aria-label={`Restore ${r.title}`}
            leftIcon={<RotateCcw className="size-4" aria-hidden="true" />}
          >
            Restore
          </Button>
        )
      }
      emptyTitle={view === 'active' ? 'No published resources yet' : 'No deleted resources'}
      emptyDescription={view === 'active' ? 'Approved submissions appear here.' : 'Removed resources can be restored from here.'}
    />
  )

  return (
    <div className="space-y-8">
      <Tabs
        label="Resource view"
        value={view}
        onChange={(id) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              if (id === 'deleted') next.set('view', 'deleted')
              else next.delete('view')
              next.delete('page')
              next.delete('q')
              return next
            },
            { replace: true },
          )
        }
        items={[
          { id: 'active', label: 'Active', content: table },
          { id: 'deleted', label: 'Deleted', content: table },
        ]}
      />
      <ConfirmDialog {...del.dialogProps} confirmLabel="Remove" />
      <ReconciliationPanel />
    </div>
  )
}

const KIND_LABELS: Record<ReconciliationItem['kind'], { label: string; help: string }> = {
  resource_file_missing: {
    label: 'Published, file missing',
    help: 'Students cannot open this resource. Remove it, or ask the contributor to upload it again.',
  },
  submission_file_missing: {
    label: 'Submission, file missing',
    help: 'Cannot be approved. Reject it with a reason so the contributor re-uploads.',
  },
  orphaned_file: { label: 'Unused file', help: 'Not referenced by any submission or resource. Safe to delete.' },
}

function ReconciliationPanel() {
  const report = useAsyncData('reconciliation', getReconciliationReport)
  const { toast } = useToast()
  const [target, setTarget] = useState<ReconciliationItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function confirmDelete() {
    if (!target || deleting) return
    setDeleting(true)
    try {
      await deleteOrphanFile(target.storage_path)
      toast({ tone: 'success', title: 'Unused file deleted' })
      setTarget(null)
      report.reload()
    } catch (err) {
      toast({ tone: 'error', title: 'Could not delete', description: err instanceof Error ? err.message : undefined })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Storage health"
        description="Checks that every submission and resource has its file, and finds unused files. Uploads less than an hour old are ignored."
        actions={
          <Button variant="secondary" onClick={report.reload} loading={report.loading}>
            Re-check
          </Button>
        }
      />
      {report.error ? (
        <ErrorState message={report.error} onRetry={report.reload} />
      ) : !report.data ? (
        <Skeleton className="h-16" />
      ) : report.data.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-success-700">
          <CheckCircle2 className="size-5" aria-hidden="true" />
          No problems found.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-card border border-border">
          {report.data.map((item) => (
            <li key={`${item.kind}-${item.ref_id}`} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <ShieldAlert className="hidden size-5 shrink-0 text-warning-600 sm:block" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">
                  {KIND_LABELS[item.kind].label}: <span className="font-normal break-all">{item.detail}</span>
                </p>
                <p className="text-xs break-all text-fg-subtle">{item.storage_path}</p>
                <p className="text-xs text-fg-muted">{KIND_LABELS[item.kind].help}</p>
              </div>
              {item.kind === 'orphaned_file' && (
                <Button variant="ghost" onClick={() => setTarget(item)} className="text-danger-700 hover:bg-danger-50" leftIcon={<Trash2 className="size-4" aria-hidden="true" />}>
                  Delete file
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={target !== null}
        title="Delete unused file?"
        message={<span className="break-all">This permanently deletes {target?.storage_path}. It cannot be undone.</span>}
        confirmLabel="Delete file"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => !deleting && setTarget(null)}
      />
    </Card>
  )
}
