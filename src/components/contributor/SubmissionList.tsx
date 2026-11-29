import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { RESOURCE_TYPE_LABELS } from '../../services/browse'
import type { SubmissionSummary } from '../../services/submissions'
import { SubmissionStatusBadge } from './SubmissionStatusBadge'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Compact, responsive list of a contributor's submissions (links to detail). */
export function SubmissionList({ rows }: { rows: SubmissionSummary[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
      {rows.map((s) => (
        <li key={s.id}>
          <Link
            to={`/contributor/submissions/${s.id}`}
            className="focus-ring flex items-center gap-3 px-4 py-3 hover:bg-surface-muted"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-fg">{s.title}</p>
              <p className="mt-0.5 text-sm text-fg-muted">
                <span className="font-mono">{s.subject.code}</span> · {RESOURCE_TYPE_LABELS[s.resource_type]} ·{' '}
                {dateFormat.format(new Date(s.submitted_at))}
              </p>
            </div>
            <SubmissionStatusBadge status={s.status} />
            <ChevronRight className="size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
