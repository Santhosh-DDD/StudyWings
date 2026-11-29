import { useEffect, type ReactNode } from 'react'
import { Breadcrumb, type Crumb } from './Breadcrumb'

interface PublicPageProps {
  /** Document title (without the StudyWings suffix). */
  title: string
  heading?: ReactNode
  description?: ReactNode
  breadcrumb?: Crumb[]
  actions?: ReactNode
  children: ReactNode
}

/** Standard content width, breadcrumb, heading and document title for public pages. */
export function PublicPage({ title, heading, description, breadcrumb, actions, children }: PublicPageProps) {
  useEffect(() => {
    document.title = `${title} · StudyWings`
  }, [title])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {breadcrumb && <Breadcrumb items={breadcrumb} />}
      {(heading || actions) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {heading && <h1 className="text-2xl font-semibold break-words text-fg sm:text-3xl">{heading}</h1>}
            {description && <div className="mt-1 text-fg-muted">{description}</div>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  )
}
