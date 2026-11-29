import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { buttonClasses } from '../components/ui'

export default function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · StudyWings'
  }, [])

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface-muted p-4 text-center">
      <p className="text-sm font-semibold text-primary-700">404</p>
      <h1 className="text-2xl font-semibold text-fg">Page not found</h1>
      <p className="max-w-md text-fg-muted">The page you are looking for does not exist or has moved.</p>
      <Link
        to="/"
        className={buttonClasses('primary')}
      >
        Back to StudyWings
      </Link>
    </main>
  )
}
