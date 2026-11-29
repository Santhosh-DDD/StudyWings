import { useCallback, useEffect, useState } from 'react'

interface State<T> {
  key: string
  data: T | undefined
  error: string | null
}

/**
 * Loads data whenever `key` changes. `loading` is derived (no synchronous
 * setState in the effect) and stale responses for an old key are ignored.
 * Pass `enabled: false` to skip loading (e.g. until a parent is selected).
 */
export function useAsyncData<T>(
  key: string,
  load: () => Promise<T>,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const [version, setVersion] = useState(0)
  const requestKey = `${key}#${version}`
  const [state, setState] = useState<State<T>>({ key: '', data: undefined, error: null })

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    load().then(
      (data) => {
        if (!cancelled) setState({ key: requestKey, data, error: null })
      },
      (err: unknown) => {
        if (!cancelled) {
          setState((prev) => ({
            key: requestKey,
            data: prev.data,
            error: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
          }))
        }
      },
    )
    return () => {
      cancelled = true
    }
    // `load` is intentionally keyed by `requestKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, enabled])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const current = state.key === requestKey

  return {
    data: enabled && current ? state.data : undefined,
    /** Last successful data, kept while reloading to avoid layout jumps. */
    previousData: enabled ? state.data : undefined,
    error: enabled && current ? state.error : null,
    loading: enabled && !current,
    reload,
  }
}
