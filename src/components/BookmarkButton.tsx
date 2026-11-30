import { Bookmark, BookmarkCheck } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useBookmark } from '../hooks/useBookmark'
import { cn } from '../lib/cn'
import type { BookmarkTarget } from '../services/bookmarks'

interface BookmarkButtonProps {
  target: BookmarkTarget
  id: string
  /** What is being bookmarked, for the accessible name (e.g. the title). */
  label: string
  /** Show the text label next to the icon. */
  showText?: boolean
  className?: string
}

const base =
  'focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60'

/** Toggle button for bookmarks. Signed-out visitors get a sign-in link instead. */
export function BookmarkButton({ target, id, label, showText = false, className }: BookmarkButtonProps) {
  const { session } = useAuth()
  const location = useLocation()
  const { ready, bookmarked, pending, toggle } = useBookmark(target, id)

  if (!session) {
    return (
      <Link
        to="/login"
        state={{ from: location.pathname + location.search }}
        className={cn(base, 'px-2 text-fg-muted hover:bg-surface-sunken hover:text-fg', className)}
        aria-label={`Sign in to bookmark ${label}`}
        title="Sign in to bookmark"
      >
        <Bookmark className="size-5" aria-hidden="true" />
        {showText && <span>Bookmark</span>}
      </Link>
    )
  }

  const Icon = bookmarked ? BookmarkCheck : Bookmark
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={!ready || pending}
      aria-pressed={bookmarked}
      aria-label={bookmarked ? `Remove bookmark: ${label}` : `Bookmark ${label}`}
      title={bookmarked ? 'Remove bookmark' : 'Bookmark'}
      className={cn(
        base,
        'px-2',
        bookmarked
          ? 'text-primary-700 hover:bg-primary-50'
          : 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
        className,
      )}
    >
      <Icon className={cn('size-5', bookmarked && 'fill-primary-100')} aria-hidden="true" />
      {showText && <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>}
    </button>
  )
}
