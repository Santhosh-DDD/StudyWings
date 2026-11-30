import { createContext } from 'react'
import type { BookmarkTarget } from '../services/bookmarks'

export interface BookmarksContextValue {
  /** True once the signed-in user's bookmarks have loaded (false when signed out). */
  ready: boolean
  error: string | null
  isBookmarked: (target: BookmarkTarget, id: string) => boolean
  isPending: (target: BookmarkTarget, id: string) => boolean
  /** Optimistic toggle; rolls back and reports if the server rejects it. */
  toggle: (target: BookmarkTarget, id: string) => Promise<void>
  reload: () => void
}

export const BookmarksContext = createContext<BookmarksContextValue | null>(null)
