import { Download, Eye, FileText, LogIn, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { PdfViewer } from '../components/pdf/PdfViewer'
import { PublicPage } from '../components/PublicPage'
import { ReportButton } from '../components/ReportModal'
import { Badge, Button, buttonClasses, Card, EmptyState, Skeleton, useToast, type BadgeTone } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import { useAuth } from '../hooks/useAuth'
import { formatBytes } from '../lib/format'
import { getResourceDetail, RESOURCE_TYPE_LABELS, type ResourceDetail } from '../services/browse'
import { downloadResource, fetchResourcePdf, recordResourceView } from '../services/storage'

const typeTone: Record<ResourceDetail['resource_type'], BadgeTone> = { notes: 'primary', pyq: 'info', syllabus: 'success' }
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

export default function ResourceView() {
  const { id = '' } = useParams()
  const resource = useAsyncData(`resource|${id}`, () => getResourceDetail(id))

  if (resource.error) {
    return (
      <PublicPage title="Resource" breadcrumb={[{ label: 'Browse', to: '/browse' }, { label: 'Resource' }]}>
        <ErrorState message={resource.error} onRetry={resource.reload} />
      </PublicPage>
    )
  }
  if (resource.loading) {
    return (
      <PublicPage title="Resource">
        <span className="sr-only" role="status">
          Loading resource…
        </span>
        <Skeleton className="h-5 w-72 max-w-full" />
        <Skeleton className="h-28" />
        <Skeleton className="h-[60dvh]" />
      </PublicPage>
    )
  }
  if (!resource.data) {
    return (
      <PublicPage title="Resource not found" breadcrumb={[{ label: 'Browse', to: '/browse' }, { label: 'Not found' }]}>
        <EmptyState
          icon={<FileText />}
          title="Resource not found"
          description="It may have been removed, or the link is incorrect."
          action={
            <Link to="/browse" className={buttonClasses('primary')}>
              Browse resources
            </Link>
          }
        />
      </PublicPage>
    )
  }
  return <ResourceContent key={resource.data.id} r={resource.data} />
}

function ResourceContent({ r }: { r: ResourceDetail }) {
  const { session, loading: authLoading } = useAuth()
  const { toast } = useToast()
  const location = useLocation()
  const [downloading, setDownloading] = useState(false)
  const signedIn = !!session

  const pdf = useAsyncData(`resource-pdf|${r.id}`, () => fetchResourcePdf(r.id), { enabled: signedIn })

  // Record the view once per open (signed-in users only; keeps latest 20).
  const recorded = useRef<string | null>(null)
  useEffect(() => {
    if (!signedIn || recorded.current === r.id) return
    recorded.current = r.id
    void recordResourceView(r.id)
  }, [signedIn, r.id])

  async function handleDownload() {
    if (downloading) return
    setDownloading(true)
    try {
      await downloadResource(r.id)
    } catch (err) {
      toast({ tone: 'error', title: 'Download failed', description: err instanceof Error ? err.message : undefined })
    } finally {
      setDownloading(false)
    }
  }

  const deptName = r.department.name

  return (
    <PublicPage
      title={r.title}
      breadcrumb={[
        { label: 'Departments', to: '/departments' },
        { label: deptName, to: `/departments/${r.department.id}` },
        { label: `Semester ${r.semester.number}`, to: `/semesters/${r.semester.id}/subjects` },
        { label: r.subject.code, to: `/subjects/${r.subject.id}` },
        { label: r.title },
      ]}
    >
      <Card>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={typeTone[r.resource_type]}>{RESOURCE_TYPE_LABELS[r.resource_type]}</Badge>
              {r.unit && <Badge tone="neutral">Unit {r.unit.unit_number}</Badge>}
              {!r.allow_download && (
                <Badge tone="warning">
                  <Eye className="size-3" aria-hidden="true" />
                  View only
                </Badge>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-semibold break-words text-fg sm:text-3xl">{r.title}</h1>
            <p className="mt-1 text-fg-muted">
              <Link to={`/subjects/${r.subject.id}`} className="focus-ring rounded font-medium text-primary-700 hover:underline">
                <span className="font-mono">{r.subject.code}</span> · {r.subject.name}
              </Link>
              {r.unit && <span> · {r.unit.title}</span>}
            </p>
            {r.description && <p className="mt-3 max-w-3xl text-fg-muted">{r.description}</p>}
            <p className="mt-3 text-sm text-fg-subtle">
              PDF · {formatBytes(r.file_size_bytes)} · Published {dateFormat.format(new Date(r.published_at))}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
            {signedIn && r.allow_download && (
              <Button
                onClick={() => void handleDownload()}
                loading={downloading}
                leftIcon={<Download className="size-4" aria-hidden="true" />}
              >
                {downloading ? 'Preparing…' : 'Download PDF'}
              </Button>
            )}
            {signedIn && !r.allow_download && (
              <p className="flex max-w-xs items-start gap-2 text-sm text-fg-muted">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Downloading is turned off for this resource. You can read it here.
              </p>
            )}
            <ReportButton target="resource" targetId={r.id} itemLabel={r.title} text="Report a problem" variant="secondary" />
          </div>
        </div>
      </Card>

      {authLoading ? (
        <Skeleton className="h-[60dvh]" />
      ) : !signedIn ? (
        <EmptyState
          icon={<Lock />}
          title="Sign in to read this PDF"
          description="Resources are free for registered StudyWings students."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link to="/login" state={{ from: location.pathname }} className={buttonClasses('primary')}>
                <LogIn className="size-4" aria-hidden="true" />
                Sign in
              </Link>
              <Link to="/register" className={buttonClasses('secondary')}>
                Create account
              </Link>
            </div>
          }
        />
      ) : pdf.error ? (
        <ErrorState message={pdf.error} onRetry={pdf.reload} />
      ) : !pdf.data ? (
        <div className="space-y-2">
          <span className="sr-only" role="status">
            Loading PDF…
          </span>
          <Skeleton className="h-[60dvh]" />
        </div>
      ) : (
        <PdfViewer data={pdf.data} title={r.title} onRetry={pdf.reload} />
      )}
    </PublicPage>
  )
}
