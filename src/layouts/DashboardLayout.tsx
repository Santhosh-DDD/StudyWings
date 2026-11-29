import { LogOut, Menu } from 'lucide-react'
import { Suspense, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import PageLoader from '../components/PageLoader'
import { Badge, Button, Modal, type BadgeTone } from '../components/ui'
import type { Role } from '../context/auth'
import { useAuth } from '../hooks/useAuth'
import { dashboardNavFor } from './navigation'
import { SidebarNav } from './SidebarNav'

const roleBadge: Record<Role, { label: string; tone: BadgeTone }> = {
  student: { label: 'Student', tone: 'neutral' },
  contributor: { label: 'Contributor', tone: 'primary' },
  admin: { label: 'Admin', tone: 'warning' },
}

/** Signed-in shell: fixed sidebar on large screens, slide-in drawer on phones and tablets. */
export default function DashboardLayout() {
  const { profile, role, user, signOut } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const sections = dashboardNavFor(role)

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
    setSigningOut(false)
    navigate('/', { replace: true })
  }

  const displayName = profile?.full_name || user?.email || 'Account'

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-surface px-4 py-2 font-medium text-primary-700 shadow-raised focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-border px-4">
          <BrandLogo />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <SidebarNav sections={sections} />
        </div>
      </aside>

      {/* Mobile / tablet drawer */}
      <Modal
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="StudyWings navigation"
        hideTitle
        placement="drawer-left"
      >
        <BrandLogo className="mb-4" />
        <SidebarNav sections={sections} onNavigate={() => setDrawerOpen(false)} />
      </Modal>

      <div className="flex min-h-dvh flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            aria-haspopup="dialog"
            className="focus-ring -ml-2 inline-flex size-11 items-center justify-center rounded-control text-fg-muted hover:bg-surface-sunken lg:hidden"
          >
            <Menu className="size-6" aria-hidden="true" />
          </button>
          <BrandLogo className="lg:hidden [&>span]:hidden sm:[&>span]:inline" />

          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-medium text-fg">{displayName}</p>
            </div>
            {role && <Badge tone={roleBadge[role].tone}>{roleBadge[role].label}</Badge>}
            <Button
              variant="ghost"
              size="md"
              onClick={() => void handleSignOut()}
              loading={signingOut}
              leftIcon={<LogOut className="size-4" aria-hidden="true" />}
              aria-label="Sign out"
            >
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
