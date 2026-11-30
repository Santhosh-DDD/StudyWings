import { Search, UserRound, Users as UsersIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ErrorState } from '../../components/ErrorState'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Textarea,
  useToast,
  type BadgeTone,
} from '../../components/ui'
import type { Role } from '../../context/auth'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import {
  rejectReasonSchema,
  listUsers,
  reviewContributorRequest,
  setUserActive,
  setUserRole,
  type AdminUser,
  type RequestStatus,
} from '../../services/admin'

const PAGE_SIZE = 20
const ROLES: Role[] = ['student', 'contributor', 'admin']
const REQUEST_STATUSES: RequestStatus[] = ['pending', 'approved', 'rejected']
const roleTone: Record<Role, BadgeTone> = { student: 'primary', contributor: 'success', admin: 'danger' }
const requestTone: Record<RequestStatus, BadgeTone> = { pending: 'warning', approved: 'success', rejected: 'neutral' }
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

type PendingAction =
  | { kind: 'role'; user: AdminUser; role: Role }
  | { kind: 'active'; user: AdminUser; active: boolean }
  | { kind: 'approve'; user: AdminUser }

export default function AdminUsers() {
  const { user: me } = useAuth()
  const { toast } = useToast()
  const [params, setParams] = useSearchParams()
  const roleParam = params.get('role')
  const requestParam = params.get('request')
  const role = ROLES.includes(roleParam as Role) ? (roleParam as Role) : ''
  const requestStatus = REQUEST_STATUSES.includes(requestParam as RequestStatus) ? (requestParam as RequestStatus) : ''
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const [searchText, setSearchText] = useState(params.get('q') ?? '')
  const search = useDebouncedValue(searchText.trim(), 350)

  useEffect(() => {
    document.title = 'Users · StudyWings admin'
  }, [])

  // Keep the debounced search in the URL (and reset to page 1 when it changes).
  useEffect(() => {
    setParams(
      (prev) => {
        if ((prev.get('q') ?? '') === search) return prev
        const next = new URLSearchParams(prev)
        if (search) next.set('q', search)
        else next.delete('q')
        next.delete('page')
        return next
      },
      { replace: true },
    )
  }, [search, setParams])

  function setFilter(key: 'role' | 'request' | 'page', value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value && !(key === 'page' && value === '1')) next.set(key, value)
        else next.delete(key)
        if (key !== 'page') next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  const list = useAsyncData(`admin-users|${search}|${role}|${requestStatus}|${page}`, () =>
    listUsers({ search, role, requestStatus, page, pageSize: PAGE_SIZE }),
  )
  const data = list.data ?? list.previousData

  const [pending, setPending] = useState<PendingAction | null>(null)
  const [rejecting, setRejecting] = useState<AdminUser | null>(null)
  const [working, setWorking] = useState(false)

  async function runPending() {
    if (!pending) return
    setWorking(true)
    try {
      if (pending.kind === 'role') {
        await setUserRole(pending.user.id, pending.role)
        toast({ tone: 'success', title: 'Role updated', description: `${label(pending.user)} is now ${pending.role}.` })
      } else if (pending.kind === 'active') {
        await setUserActive(pending.user.id, pending.active)
        toast({ tone: 'success', title: pending.active ? 'Account reactivated' : 'Account deactivated' })
      } else if (pending.user.request) {
        await reviewContributorRequest(pending.user.request.id, true)
        toast({ tone: 'success', title: 'Contributor request approved' })
      }
      setPending(null)
      list.reload()
    } catch (err) {
      toast({ tone: 'error', title: 'Action failed', description: err instanceof Error ? err.message : undefined })
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Users</h1>
        <p className="mt-1 text-fg-muted">Manage roles, contributor requests and account access. Every change is audited.</p>
      </div>

      <Card>
        <form onSubmit={(e: FormEvent) => e.preventDefault()} className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]" role="search">
          <Input
            label="Search"
            placeholder="Name or email"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            maxLength={100}
            endAdornment={<Search className="size-4 text-fg-subtle" aria-hidden="true" />}
          />
          <Select
            label="Role"
            value={role}
            onChange={(e) => setFilter('role', e.target.value)}
            placeholder="All roles"
            options={ROLES.map((r) => ({ value: r, label: r[0].toUpperCase() + r.slice(1) }))}
          />
          <Select
            label="Contributor request"
            value={requestStatus}
            onChange={(e) => setFilter('request', e.target.value)}
            placeholder="Any"
            options={REQUEST_STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))}
          />
        </form>
      </Card>

      {list.error && !data ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !data ? (
        <div className="space-y-2">
          <span className="sr-only" role="status">
            Loading users…
          </span>
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : data.rows.length === 0 ? (
        <EmptyState icon={<UsersIcon />} title="No users match" description="Try a different search or filter." />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-fg-muted" aria-live="polite">
            {data.total} user{data.total === 1 ? '' : 's'}
          </p>
          <ul className={`space-y-3 ${list.loading ? 'opacity-60' : ''}`}>
            {data.rows.map((u) => (
              <li key={u.id}>
                <UserRow
                  user={u}
                  isMe={u.id === me?.id}
                  onRole={(r) => setPending({ kind: 'role', user: u, role: r })}
                  onActive={(a) => setPending({ kind: 'active', user: u, active: a })}
                  onApprove={() => setPending({ kind: 'approve', user: u })}
                  onReject={() => setRejecting(u)}
                />
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            pageCount={Math.ceil(data.total / PAGE_SIZE)}
            onPageChange={(p) => setFilter('page', String(p))}
            label="User pages"
          />
        </div>
      )}

      <ConfirmDialog
        open={!!pending}
        title={confirmTitle(pending)}
        message={confirmMessage(pending)}
        confirmLabel={confirmLabel(pending)}
        tone={pending?.kind === 'active' && !pending.active ? 'danger' : 'primary'}
        loading={working}
        onConfirm={() => void runPending()}
        onCancel={() => setPending(null)}
      />
      <RejectRequestModal
        user={rejecting}
        onClose={() => setRejecting(null)}
        onDone={() => {
          setRejecting(null)
          list.reload()
        }}
      />
    </div>
  )
}

function label(u: AdminUser) {
  return u.fullName || u.email
}

function confirmTitle(p: PendingAction | null) {
  if (!p) return ''
  if (p.kind === 'role') return 'Change role?'
  if (p.kind === 'active') return p.active ? 'Reactivate account?' : 'Deactivate account?'
  return 'Approve contributor request?'
}

function confirmMessage(p: PendingAction | null) {
  if (!p) return ''
  if (p.kind === 'role') {
    const extra =
      p.role === 'admin'
        ? ' Admins can manage every user, resource and setting.'
        : p.user.role === 'admin'
          ? ' They will lose all admin access.'
          : ''
    return `${label(p.user)} will change from ${p.user.role} to ${p.role}.${extra}`
  }
  if (p.kind === 'active') {
    return p.active
      ? `${label(p.user)} will be able to use StudyWings again.`
      : `${label(p.user)} will be blocked from signed-in features, contributor tools and admin access.`
  }
  return `${label(p.user)} will become a contributor and can upload resources for review.`
}

function confirmLabel(p: PendingAction | null) {
  if (!p) return 'Confirm'
  if (p.kind === 'role') return 'Change role'
  if (p.kind === 'active') return p.active ? 'Reactivate' : 'Deactivate'
  return 'Approve'
}

function UserRow({
  user: u,
  isMe,
  onRole,
  onActive,
  onApprove,
  onReject,
}: {
  user: AdminUser
  isMe: boolean
  onRole: (r: Role) => void
  onActive: (active: boolean) => void
  onApprove: () => void
  onReject: () => void
}) {
  const [nextRole, setNextRole] = useState<Role>(u.role)
  const pendingRequest = u.request?.status === 'pending' ? u.request : null

  return (
    <Card padding="sm" className="space-y-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700" aria-hidden="true">
            <UserRound className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">
              {u.fullName || 'Name not set'} {isMe && <span className="text-sm font-normal text-fg-muted">(you)</span>}
            </p>
            <p className="truncate text-sm text-fg-muted">{u.email}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Badge tone={roleTone[u.role]} className="capitalize">
                {u.role}
              </Badge>
              {!u.isActive && <Badge tone="danger">Deactivated</Badge>}
              {u.request && (
                <Badge tone={requestTone[u.request.status]} className="capitalize">
                  Request {u.request.status}
                </Badge>
              )}
            </div>
          </div>
        </div>
        <p className="text-sm text-fg-subtle md:text-right">
          Joined {dateFormat.format(new Date(u.createdAt))}
          <br />
          {u.lastSignInAt ? `Last sign-in ${dateFormat.format(new Date(u.lastSignInAt))}` : 'Never signed in'}
        </p>
      </div>

      {pendingRequest && (
        <div className="space-y-2 rounded-control border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900">
          <p className="font-medium">Contributor request · {dateFormat.format(new Date(pendingRequest.createdAt))}</p>
          {pendingRequest.message ? <p className="whitespace-pre-line">{pendingRequest.message}</p> : <p>No message.</p>}
          {isMe ? (
            <p>You cannot review your own request.</p>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button size="sm" onClick={onApprove}>
                Approve
              </Button>
              <Button size="sm" variant="secondary" onClick={onReject}>
                Reject
              </Button>
            </div>
          )}
        </div>
      )}

      {isMe ? (
        <p className="text-sm text-fg-muted">You cannot change your own role or deactivate your own account.</p>
      ) : (
        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-end">
          <Select
            label="Role"
            value={nextRole}
            onChange={(e) => setNextRole(e.target.value as Role)}
            options={ROLES.map((r) => ({ value: r, label: r[0].toUpperCase() + r.slice(1) }))}
            containerClassName="sm:w-48"
          />
          <Button variant="secondary" disabled={nextRole === u.role} onClick={() => onRole(nextRole)}>
            Change role
          </Button>
          <Button variant={u.isActive ? 'ghost' : 'secondary'} className="sm:ml-auto" onClick={() => onActive(!u.isActive)}>
            {u.isActive ? 'Deactivate account' : 'Reactivate account'}
          </Button>
        </div>
      )}
    </Card>
  )
}

function RejectRequestModal({ user, onClose, onDone }: { user: AdminUser | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user?.request || saving) return
    const parsed = rejectReasonSchema.safeParse({ reason })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a reason.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await reviewContributorRequest(user.request.id, false, parsed.data.reason)
      toast({ tone: 'success', title: 'Contributor request rejected', description: 'The user can see your reason.' })
      setReason('')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reject the request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      dismissible={!saving}
      title="Reject contributor request"
      description={user ? `The reason is shown to ${label(user)}.` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="reject-request-form" variant="danger" loading={saving}>
            Reject request
          </Button>
        </>
      }
    >
      <form id="reject-request-form" onSubmit={handleSubmit} noValidate>
        <Textarea
          label="Reason"
          rows={4}
          maxLength={1000}
          showCount
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error ?? undefined}
          required
        />
      </form>
    </Modal>
  )
}
