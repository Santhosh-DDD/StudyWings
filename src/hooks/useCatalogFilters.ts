import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

export const CATALOG_LEVELS = ['department', 'regulation', 'semester', 'subject', 'unit'] as const
export type CatalogLevel = (typeof CATALOG_LEVELS)[number]
export type CatalogSelection = Record<CatalogLevel, string>

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Cascading catalog selection + page + search, stored in the URL query so a
 * refresh or shared link keeps the same view. Invalid ids are ignored.
 */
export function useCatalogFilters() {
  const [params, setParams] = useSearchParams()

  const selection = useMemo(() => {
    const out = {} as CatalogSelection
    let parentOk = true
    for (const level of CATALOG_LEVELS) {
      const v = params.get(level) ?? ''
      out[level] = parentOk && UUID_RE.test(v) ? v : ''
      parentOk = out[level] !== ''
    }
    return out
  }, [params])

  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)
  const query = (params.get('q') ?? '').slice(0, 100)

  const update = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          mutate(next)
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  const setLevel = useCallback(
    (level: CatalogLevel, value: string) =>
      update((next) => {
        const idx = CATALOG_LEVELS.indexOf(level)
        if (value) next.set(level, value)
        else next.delete(level)
        for (const deeper of CATALOG_LEVELS.slice(idx + 1)) next.delete(deeper)
        next.delete('page')
        next.delete('q')
      }),
    [update],
  )

  const setPage = useCallback(
    (p: number) =>
      update((next) => {
        if (p > 1) next.set('page', String(p))
        else next.delete('page')
      }),
    [update],
  )

  const setQuery = useCallback(
    (q: string) =>
      update((next) => {
        if (q.trim()) next.set('q', q.trim())
        else next.delete('q')
        next.delete('page')
      }),
    [update],
  )

  return { selection, page, query, setLevel, setPage, setQuery }
}
