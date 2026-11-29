import { Construction } from 'lucide-react'
import { useEffect } from 'react'
import ContributorRequestNotice from '../components/ContributorRequestNotice'
import { Badge, Card, CardHeader } from '../components/ui'
import { useAuth } from '../hooks/useAuth'

interface PlaceholderProps {
  title: string
  /** Playbook session that will build this page. */
  session: number
  /** Show account and contributor-request status (dashboards). */
  showAccount?: boolean
}

/**
 * TEMPORARY route placeholder, rendered inside PublicLayout or DashboardLayout.
 * Clearly labelled as not built yet; replaced by the real page in the named session.
 */
export default function Placeholder({ title, session, showAccount = false }: PlaceholderProps) {
  const { user, profile } = useAuth()

  useEffect(() => {
    document.title = `${title} · StudyWings`
  }, [title])

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-0">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-fg sm:text-3xl">{title}</h1>
        <Badge tone="warning">
          <Construction className="size-3.5" aria-hidden="true" />
          Temporary placeholder — built in Session {session}
        </Badge>
      </div>

      {showAccount && profile && (
        <Card>
          <CardHeader title="Your account" />
          <dl className="grid gap-2 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-6">
            <dt className="font-medium text-fg-subtle">Name</dt>
            <dd className="text-fg">{profile.full_name || '—'}</dd>
            <dt className="font-medium text-fg-subtle">Email</dt>
            <dd className="break-all text-fg">{user?.email}</dd>
            <dt className="font-medium text-fg-subtle">Role</dt>
            <dd className="text-fg capitalize">{profile.role}</dd>
          </dl>
          <div className="mt-5">
            <ContributorRequestNotice />
          </div>
        </Card>
      )}
    </div>
  )
}
