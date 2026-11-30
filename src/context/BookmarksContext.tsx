import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import {
  addBookmark,
  bookmarkKey,
  listBookmarkKeys,
  removeBookmark,
  type BookmarkTarget,
} from '../services/bookmarks'
import { BookmarksContext, type BookmarksContextValue } from './bookmarks'

interface LoadedState {
  userId: string
  version: number
  keys: Set<string>
  error: string | null
}

/**
 * Loads the signed-in user's bookmark ids once and shares them with every
 * BookmarkButton, so lists do not issue one request per card.
 */
export function BookmarksProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const userId = user?.id ?? null
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<LoadedState | null>(null)
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  const pendingRef = useRef(new Set<string>())

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    listBookmarkKeys(userId).then(
      (keys) => {
        if (!cancelled) setState({ userId, version, keys, error: null })
      },
      (err: unknown) => {
        if (!cancelled) {
          setState({
            userId,
            version,
            keys: new Set(),
            error: err instanceof Error ? err.message : 'Could not load your bookmarks.',
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [userId, version])

  const current = state && userId && state.userId === userId ? state : null
  const keys = current?.keys

  const setKey = useCallback((key: string, on: boolean) => {
    setState((prev) => {
      if (!prev) return prev
      const next = new Set(prev.keys)
      if (on) next.add(key)
      else next.delete(key)
      return { ...prev, keys: next }
    })
  }, [])

  const markPending = useCallback((key: string, on: boolean) => {
    if (on) pendingRef.current.add(key)
    else pendingRef.current.delete(key)
    setPending(new Set(pendingRef.current))
  }, [])

  const toggle = useCallback(
    async (target: BookmarkTarget, id: string) => {
      const key = bookmarkKey(target, id)
      if (!keys || pendingRef.current.has(key)) return
      const was = keys.has(key)
      markPending(key, true)
      setKey(key, !was)
      try {
        if (was) await removeBookmark(target, id)
        else await addBookmark(target, id)
      } catch (err) {
        setKey(key, was)
        toast({
          tone: 'error',
          title: was ? 'Bookmark not removed' : 'Bookmark not saved',
          description: err instanceof Error ? err.message : 'Please try again.',
        })
      } finally {
        markPending(key, false)
      }
    },
    [keys, markPending, setKey, toast],
  )

  const value = useMemo<BookmarksContextValue>(
    () => ({
      ready: !!keys,
      error: current?.error ?? null,
      isBookmarked: (target, id) => !!keys?.has(bookmarkKey(target, id)),
      isPending: (target, id) => pending.has(bookmarkKey(target, id)),
      toggle,
      reload: () => setVersion((v) => v + 1),
    }),
    [keys, current?.error, pending, toggle],
  )

  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>
}
