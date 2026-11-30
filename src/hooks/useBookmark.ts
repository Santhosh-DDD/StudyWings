import { useCallback, useContext } from 'react'
import { BookmarksContext, type BookmarksContextValue } from '../context/bookmarks'
import type { BookmarkTarget } from '../services/bookmarks'

export function useBookmarks(): BookmarksContextValue {
  const ctx = useContext(BookmarksContext)
  if (!ctx) throw new Error('useBookmarks must be used inside <BookmarksProvider>')
  return ctx
}

/**
 * Bookmark state for one item. Toggling is optimistic: the UI changes at once
 * and rolls back (with an error toast) if the server rejects the change.
 */
export function useBookmark(target: BookmarkTarget, id: string) {
  const { ready, isBookmarked, isPending, toggle } = useBookmarks()
  const toggleThis = useCallback(() => toggle(target, id), [toggle, target, id])
  return {
    ready,
    bookmarked: isBookmarked(target, id),
    pending: isPending(target, id),
    toggle: toggleThis,
  }
}
