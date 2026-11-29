import { ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Role } from '../context/auth'
import { homePathFor, useAuth } from '../hooks/useAuth'
import PageLoader from './PageLoader'
import { Button, buttonClasses, Card } from './ui'

interface ProtectedRouteProps {
  /** Roles allowed to view the route. Omit to allow any signed-in user. */
  allow?: readonly Role[]
  children?: ReactNode
}

/**
 * UX-only route guard. Real authorization is enforced by Supabase RLS
 * and trusted server-side functions.
 */
export default function ProtectedRoute({ allow, children }: ProtectedRouteProps) {
  const { session, profile, role, loading, profileError, signOut, refreshProfile } = useAuth()
  const location = useLocation()

  if (loading) return <PageLoader label="Checking your account…" />

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  if (profileError || !profile) {
    return (
      <Notice
        title="We couldn't load your account"
        body={profileError ?? 'Please try again.'}
        actions={
          <>
            <Button onClick={() => void refreshProfile()}>Try again</Button>
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </>
        }
      />
    )
  }

  if (!profile.is_active) {
    return (
      <Notice
        title="Account deactivated"
        body="Your StudyWings account has been deactivated. Contact an administrator if you think this is a mistake."
        actions={
          <Button variant="secondary" onClick={() => void signOut()}>
            Sign out
          </Button>
        }
      />
    )
  }

  if (allow && (!role || !allow.includes(role))) {
    return (
      <Notice
        title="You don't have access to this page"
        body={
          allow.includes('contributor') && role === 'student'
            ? 'This area is for approved contributors. You can request contributor access from your dashboard.'
            : 'This area is restricted to authorized users.'
        }
        actions={
          <Link to={homePathFor(role)} className={buttonClasses('primary')}>
            Go to my dashboard
          </Link>
        }
      />
    )
  }

  return children ?? <Outlet />
}

function Notice({ title, body, actions }: { title: string; body: string; actions: ReactNode }) {
  return (
    <section className="flex min-h-[60vh] items-center justify-center p-4" aria-labelledby="access-notice-title">
      <Card className="w-full max-w-md text-center">
        <ShieldAlert className="mx-auto size-10 text-warning-600" aria-hidden="true" />
        <h1 id="access-notice-title" className="mt-3 text-xl font-semibold text-fg">
          {title}
        </h1>
        <p className="mt-2 text-fg-muted">{body}</p>
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">{actions}</div>
      </Card>
    </section>
  )
}
