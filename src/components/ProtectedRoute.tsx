import { ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import type { Role } from '../context/AuthContext'
import { homePathFor, useAuth } from '../hooks/useAuth'
import PageLoader from './PageLoader'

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
            <button type="button" onClick={() => void refreshProfile()} className={primaryBtn}>
              Try again
            </button>
            <button type="button" onClick={() => void signOut()} className={secondaryBtn}>
              Sign out
            </button>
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
          <button type="button" onClick={() => void signOut()} className={secondaryBtn}>
            Sign out
          </button>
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
          <Link to={homePathFor(role)} className={primaryBtn}>
            Go to my dashboard
          </Link>
        }
      />
    )
  }

  return children ?? <Outlet />
}

const primaryBtn =
  'inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600'
const secondaryBtn =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600'

function Notice({ title, body, actions }: { title: string; body: string; actions: ReactNode }) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-4">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <ShieldAlert className="mx-auto size-10 text-amber-500" aria-hidden="true" />
        <h1 className="mt-3 text-xl font-semibold text-slate-900">{title}</h1>
        <p className="mt-2 text-slate-600">{body}</p>
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">{actions}</div>
      </section>
    </main>
  )
}
