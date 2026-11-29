import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface PaginationProps {
  /** 1-based current page. */
  page: number
  pageCount: number
  onPageChange: (page: number) => void
  label?: string
  className?: string
}

type PageToken = number | 'gap-start' | 'gap-end'

function pageTokens(page: number, count: number): PageToken[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const tokens: PageToken[] = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(count - 1, page + 1)
  if (start > 2) tokens.push('gap-start')
  for (let p = start; p <= end; p++) tokens.push(p)
  if (end < count - 1) tokens.push('gap-end')
  tokens.push(count)
  return tokens
}

const itemBase =
  'focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'

export function Pagination({ page, pageCount, onPageChange, label = 'Pagination', className }: PaginationProps) {
  if (pageCount <= 1) return null
  const current = Math.min(Math.max(1, page), pageCount)

  return (
    <nav aria-label={label} className={cn('flex items-center justify-between gap-2 sm:justify-center', className)}>
      <button
        type="button"
        onClick={() => onPageChange(current - 1)}
        disabled={current === 1}
        className={cn(itemBase, 'gap-1 border border-border-strong bg-surface text-fg hover:bg-surface-sunken')}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        <span>Previous</span>
      </button>

      <p className="text-sm text-fg-muted sm:hidden" aria-live="polite">
        Page {current} of {pageCount}
      </p>

      <ul className="hidden items-center gap-1 sm:flex">
        {pageTokens(current, pageCount).map((token) =>
          typeof token === 'number' ? (
            <li key={token}>
              <button
                type="button"
                onClick={() => onPageChange(token)}
                aria-current={token === current ? 'page' : undefined}
                aria-label={`Page ${token}`}
                className={cn(
                  itemBase,
                  token === current ? 'bg-primary-600 text-fg-inverse' : 'text-fg-muted hover:bg-surface-sunken',
                )}
              >
                {token}
              </button>
            </li>
          ) : (
            <li key={token} aria-hidden="true" className="px-1 text-fg-subtle">
              …
            </li>
          ),
        )}
      </ul>

      <button
        type="button"
        onClick={() => onPageChange(current + 1)}
        disabled={current === pageCount}
        className={cn(itemBase, 'gap-1 border border-border-strong bg-surface text-fg hover:bg-surface-sunken')}
      >
        <span>Next</span>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
