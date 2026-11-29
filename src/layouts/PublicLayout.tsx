import { Menu, Search, X } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import PageLoader from '../components/PageLoader'
import { SearchBar } from '../components/SearchBar'
import { buttonClasses } from '../components/ui'
import { homePathFor, useAuth } from '../hooks/useAuth'
import { cn } from '../lib/cn'
import { publicNav } from './navigation'

const CURRENT_YEAR = new Date().getFullYear()

export default function PublicLayout() {
  const { session, role, loading } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  // Between lg and xl the header has no room for the full search box.
  const [searchOpen, setSearchOpen] = useState(false)
  const close = () => setMenuOpen(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const authActions = loading ? null : session ? (
    <Link to={homePathFor(role)} onClick={close} className={buttonClasses('primary', 'md')}>
      My dashboard
    </Link>
  ) : (
    <>
      <Link to="/login" onClick={close} className={buttonClasses('ghost', 'md')}>
        Sign in
      </Link>
      <Link to="/register" onClick={close} className={buttonClasses('primary', 'md')}>
        Create account
      </Link>
    </>
  )

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-surface px-4 py-2 font-medium text-primary-700 shadow-raised focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:px-8">
          <BrandLogo />

          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {publicNav.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'focus-ring inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium transition-colors',
                        isActive ? 'text-primary-700' : 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <SearchBar className="hidden w-64 xl:block" />
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-expanded={searchOpen}
            aria-controls="header-search"
            aria-label={searchOpen ? 'Close search' : 'Search'}
            className="focus-ring hidden size-11 items-center justify-center rounded-control text-fg-muted hover:bg-surface-sunken lg:inline-flex xl:hidden"
          >
            {searchOpen ? <X className="size-5" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
          </button>

          <div className="hidden items-center gap-2 lg:flex">{authActions}</div>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="focus-ring inline-flex size-11 items-center justify-center rounded-control text-fg-muted hover:bg-surface-sunken lg:hidden"
          >
            {menuOpen ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
          </button>
        </div>

        {searchOpen && (
          <div id="header-search" className="hidden border-t border-border bg-surface px-4 py-3 lg:block xl:hidden">
            <SearchBar className="mx-auto max-w-2xl" onNavigate={() => setSearchOpen(false)} />
          </div>
        )}

        {menuOpen && (
          <div id="mobile-menu" className="border-t border-border bg-surface px-4 pt-2 pb-4 lg:hidden">
            <SearchBar className="mb-2 xl:hidden" onNavigate={close} />
            <nav aria-label="Main mobile">
              <ul className="space-y-0.5">
                {publicNav.map(({ to, label, icon: Icon, end }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={end}
                      onClick={close}
                      className={({ isActive }) =>
                        cn(
                          'focus-ring flex min-h-11 items-center gap-3 rounded-control px-3 font-medium',
                          isActive ? 'bg-primary-50 text-primary-700' : 'text-fg-muted hover:bg-surface-sunken',
                        )
                      }
                    >
                      <Icon className="size-5" aria-hidden="true" />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="mt-3 grid gap-2 border-t border-border pt-3 [&>a]:w-full">{authActions}</div>
          </div>
        )}
      </header>

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div className="sm:col-span-2">
            <BrandLogo />
            <p className="mt-2 max-w-sm text-sm text-fg-muted">
              Notes, previous-year questions, syllabus and AI-powered practice for engineering students — in one place.
            </p>
          </div>
          <FooterLinks
            title="Explore"
            links={[
              { to: '/departments', label: 'Departments' },
              { to: '/browse', label: 'Browse resources' },
            ]}
          />
          <FooterLinks
            title="StudyWings"
            links={[
              { to: '/about', label: 'About' },
              { to: '/contact', label: 'Contact' },
              { to: '/register', label: 'Become a contributor' },
            ]}
          />
        </div>
        <div className="border-t border-border">
          <p className="mx-auto max-w-7xl px-4 py-4 text-sm text-fg-subtle sm:px-6 lg:px-8">
            © {CURRENT_YEAR} StudyWings
          </p>
        </div>
      </footer>
    </div>
  )
}

function FooterLinks({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      <ul className="mt-2">
        {links.map((l) => (
          <li key={l.to}>
            <Link
              to={l.to}
              className="focus-ring inline-flex min-h-11 items-center rounded-control text-sm text-fg-muted hover:text-primary-700"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
