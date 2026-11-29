import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { STATUS_LABELS, type SubmissionStatus } from '../../services/submissions'
import { Badge } from '../ui'

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  if (status === 'approved')
    return (
      <Badge tone="success">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        {STATUS_LABELS.approved}
      </Badge>
    )
  if (status === 'rejected')
    return (
      <Badge tone="danger">
        <XCircle className="size-3.5" aria-hidden="true" />
        {STATUS_LABELS.rejected}
      </Badge>
    )
  return (
    <Badge tone="warning">
      <Clock className="size-3.5" aria-hidden="true" />
      {STATUS_LABELS.pending}
    </Badge>
  )
}
