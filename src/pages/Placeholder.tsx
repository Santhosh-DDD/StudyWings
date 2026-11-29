import { Construction, LogOut } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import ContributorRequestNotice from '../components/ContributorRequestNotice'
import { useAuth } from '../hooks/useAuth'

interface PlaceholderProps {
  title: string
  /** Playbook session that will build this page. */
  session: number
  /** Show account and contributor-request status (dashboards). */
  showAccount?: boolean
}

/**
 * TEMPORARY route placeholder. Clearly labelled as not built yet.
 * Each one is replaced by the real page in the named session.
 */
export default function Placeholder({ title, session, showAccount = false }: PlaceholderProps) {
  const { user, profile, signOut } = useAuth()

  useEffect(() => {
    document.title = `${title} · StudyWings`
  }, [title])

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="inline-flex min-h-11 items-center rounded text-lg font-semibold text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600">
            StudyWings
          </Link>
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          ) : (
            <nav aria-label="Account" className="flex gap-1">
              <Link to="/login" className="inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-slate-700 hover:bg-slate-100">
                Sign in
              </Link>
              <Link to="/register" className="inline-flex min-h-11 items-center rounded-lg bg-indigo-600 px-3 font-medium text-white hover:bg-indigo-700">
                Create account
              </Link>
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-2 inline-flex items-center gap-2 rounded-md bg-amber-50 px-2 py-1 text-sm text-amber-800">
            <Construction className="size-4" aria-hidden="true" />
            Temporary placeholder — this page is built in Session {session}.
          </p>
        </div>

        {showAccount && profile && (
          <section aria-labelledby="account-heading" className="space-y-4">
            <h2 id="account-heading" className="text-lg font-semibold text-slate-900">
              Your account
            </h2>
            <dl className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-6">
              <dt className="font-medium text-slate-500">Name</dt>
              <dd className="text-slate-900">{profile.full_name || '—'}</dd>
              <dt className="font-medium text-slate-500">Email</dt>
              <dd className="break-all text-slate-900">{user?.email}</dd>
              <dt className="font-medium text-slate-500">Role</dt>
              <dd className="capitalize text-slate-900">{profile.role}</dd>
            </dl>
            <ContributorRequestNotice />
          </section>
        )}
      </main>
    </div>
  )
}
