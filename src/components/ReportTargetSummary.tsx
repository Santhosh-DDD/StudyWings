import { FileText, ListTree, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { REPORT_TARGET_LABELS, type ReportRow } from '../services/reports'

const ICONS = { resource: FileText, subject: ListTree, practice_question: Sparkles } as const

function excerpt(text: string, max = 140): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

/** What a report points at, with a link where the item has its own page. */
export function ReportTargetSummary({ report: r, full = false }: { report: ReportRow; full?: boolean }) {
  const Icon = ICONS[r.target_type]
  const linkClass = 'focus-ring rounded font-medium text-primary-700 hover:underline break-words'

  let body
  if (r.target_type === 'resource') {
    body = r.resource ? (
      <Link to={`/resource/${r.resource.id}`} className={linkClass}>
        {r.resource.title}
      </Link>
    ) : (
      <span className="text-fg-subtle italic">Resource no longer available</span>
    )
  } else if (r.target_type === 'subject') {
    body = r.subject ? (
      <Link to={`/subjects/${r.subject.id}`} className={linkClass}>
        <span className="font-mono">{r.subject.code}</span> · {r.subject.name}
      </Link>
    ) : (
      <span className="text-fg-subtle italic">Subject no longer available</span>
    )
  } else {
    body = r.question ? (
      <span className={full ? 'whitespace-pre-line break-words text-fg' : 'break-words text-fg'}>
        {full ? r.question.question : excerpt(r.question.question)}
        {full && <span className="mt-1 block text-sm text-fg-muted">Topic: {r.question.topic}</span>}
      </span>
    ) : (
      <span className="text-fg-subtle italic">Question no longer available</span>
    )
  }

  return (
    <div className="flex min-w-0 items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-fg-subtle uppercase">{REPORT_TARGET_LABELS[r.target_type]}</p>
        <div className="text-sm">{body}</div>
      </div>
    </div>
  )
}
