import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface Crumb {
  label: string
  to?: string
}

/** Accessible breadcrumb trail. The last item is the current page. Wraps on narrow screens. */
export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm text-fg-subtle">
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1">
              {i > 0 && <ChevronRight className="size-4 shrink-0" aria-hidden="true" />}
              {last || !item.to ? (
                <span aria-current={last ? 'page' : undefined} className="truncate font-medium text-fg">
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.to}
                  className="focus-ring inline-flex min-h-11 items-center truncate rounded-control hover:text-primary-700 hover:underline"
                >
                  {item.label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
