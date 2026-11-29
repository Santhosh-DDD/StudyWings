import { Download, Eye, FileText } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatBytes } from '../lib/format'
import { RESOURCE_TYPE_LABELS, type ResourceSummary } from '../services/browse'
import { Badge, buttonClasses, Card, type BadgeTone } from './ui'

const typeTone: Record<ResourceSummary['resource_type'], BadgeTone> = {
  notes: 'primary',
  pyq: 'info',
  syllabus: 'success',
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

interface ResourceCardProps {
  resource: ResourceSummary
  /** Show the subject code/name (useful in cross-subject lists). */
  showSubject?: boolean
  /** Reserved slot for a bookmark control (added in a later session). */
  headerAction?: ReactNode
}

/**
 * Published resource summary. "View" opens the resource page; downloading is
 * offered there and enforced server-side via signed URLs.
 */
export function ResourceCard({ resource, showSubject = false, headerAction }: ResourceCardProps) {
  return (
    <Card padding="sm" className="flex h-full flex-col">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-600">
          <FileText className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={typeTone[resource.resource_type]}>{RESOURCE_TYPE_LABELS[resource.resource_type]}</Badge>
            {resource.allow_download && (
              <Badge tone="neutral">
                <Download className="size-3" aria-hidden="true" />
                Downloadable
              </Badge>
            )}
          </div>
          <h3 className="mt-1.5 font-medium break-words text-fg">{resource.title}</h3>
          {showSubject && (
            <p className="mt-0.5 text-sm text-fg-muted">
              <span className="font-mono">{resource.subject.code}</span> · {resource.subject.name}
            </p>
          )}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>
      {resource.description && <p className="mt-2 line-clamp-2 text-sm text-fg-muted">{resource.description}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        <p className="text-xs text-fg-subtle">
          PDF · {formatBytes(resource.file_size_bytes)} · {dateFormat.format(new Date(resource.published_at))}
        </p>
        <Link
          to={`/resource/${resource.id}`}
          className={buttonClasses('secondary', 'md')}
          aria-label={`View ${resource.title}`}
        >
          <Eye className="size-4" aria-hidden="true" />
          View
        </Link>
      </div>
    </Card>
  )
}
