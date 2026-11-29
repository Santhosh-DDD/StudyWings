import { BookOpen, ListTree, Loader2, Search, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { cn } from '../lib/cn'
import { MIN_SEARCH_LENGTH, searchCatalog, type SearchResult } from '../services/publicSite'

interface SearchBarProps {
  /** Larger input for the home hero. */
  size?: 'md' | 'lg'
  className?: string
  /** Called after navigating to a result (e.g. to close a mobile menu). */
  onNavigate?: () => void
}

function resultHref(r: SearchResult) {
  return r.kind === 'topic' && r.unit_id ? `/subjects/${r.subject_id}?unit=${r.unit_id}` : `/subjects/${r.subject_id}`
}

/** Debounced catalog search with an accessible combobox/listbox (arrow keys, Enter, Esc). */
export function SearchBar({ size = 'md', className, onNavigate }: SearchBarProps) {
  const id = useId()
  const listId = `${id}-results`
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const query = useDebouncedValue(text.trim(), 250)
  const [state, setState] = useState<{ query: string; results: SearchResult[]; error: string | null }>({
    query: '',
    results: [],
    error: null,
  })

  useEffect(() => {
    if (query.length < MIN_SEARCH_LENGTH) return
    let cancelled = false
    searchCatalog(query).then(
      (results) => !cancelled && setState({ query, results, error: null }),
      (err: unknown) =>
        !cancelled && setState({ query, results: [], error: err instanceof Error ? err.message : 'Search failed.' }),
    )
    return () => {
      cancelled = true
    }
  }, [query])

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const tooShort = text.trim().length < MIN_SEARCH_LENGTH
  const loading = !tooShort && (state.query !== query || query !== text.trim())
  const results = !tooShort && state.query === query ? state.results : []
  const showPanel = open && !tooShort

  function go(r: SearchResult) {
    setOpen(false)
    setText('')
    setActive(-1)
    navigate(resultHref(r))
    onNavigate?.()
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => (results.length ? (a + 1) % results.length : -1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (results.length ? (a - 1 + results.length) % results.length : -1))
    } else if (e.key === 'Enter') {
      const r = results[active] ?? results[0]
      if (r) {
        e.preventDefault()
        go(r)
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        setOpen(false)
        setActive(-1)
      }
    }
  }

  const large = size === 'lg'

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <label htmlFor={`${id}-input`} className="sr-only">
        Search subjects and topics
      </label>
      <Search
        className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-fg-subtle', large ? 'left-4 size-5' : 'left-3 size-4')}
        aria-hidden="true"
      />
      <input
        id={`${id}-input`}
        type="search"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-activedescendant={showPanel && active >= 0 ? `${id}-opt-${active}` : undefined}
        placeholder={large ? 'Search a subject code, name or topic…' : 'Search subjects, topics…'}
        value={text}
        maxLength={100}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={cn(
          'block w-full rounded-control border border-border-strong bg-surface text-fg placeholder:text-fg-subtle',
          'focus:border-primary-500 focus:outline-2 focus:outline-offset-0 focus:outline-primary-200 [&::-webkit-search-cancel-button]:hidden',
          large ? 'min-h-13 py-3 pr-12 pl-12 text-base sm:text-lg' : 'min-h-11 py-2 pr-10 pl-9 text-base',
        )}
      />
      {text && (
        <button
          type="button"
          onClick={() => {
            setText('')
            setActive(-1)
          }}
          aria-label="Clear search"
          className="focus-ring absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-control text-fg-subtle hover:text-fg"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-card border border-border bg-surface shadow-overlay">
          {loading && results.length === 0 ? (
            <p role="status" className="flex items-center gap-2 px-4 py-3 text-sm text-fg-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Searching…
            </p>
          ) : state.error && state.query === query ? (
            <p role="alert" className="px-4 py-3 text-sm text-danger-700">
              {state.error}
            </p>
          ) : results.length === 0 ? (
            <p role="status" className="px-4 py-3 text-sm text-fg-muted">
              No subjects or topics match “{text.trim()}”.
            </p>
          ) : null}
          <ul id={listId} role="listbox" aria-label="Search results" className="max-h-[60dvh] overflow-y-auto">
            {results.map((r, i) => (
              <li
                key={`${r.kind}-${r.subject_id}-${r.unit_id ?? ''}-${r.topic_title ?? ''}`}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => go(r)}
                onMouseEnter={() => setActive(i)}
                className={cn('flex min-h-11 cursor-pointer items-start gap-3 px-4 py-2.5', i === active ? 'bg-primary-50' : 'hover:bg-surface-muted')}
              >
                {r.kind === 'topic' ? (
                  <ListTree className="mt-0.5 size-4 shrink-0 text-primary-600" aria-hidden="true" />
                ) : (
                  <BookOpen className="mt-0.5 size-4 shrink-0 text-primary-600" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  {r.kind === 'topic' ? (
                    <>
                      <p className="truncate text-sm font-medium text-fg">{r.topic_title}</p>
                      <p className="truncate text-xs text-fg-muted">
                        Unit {r.unit_number} · <span className="font-mono">{r.subject_code}</span> {r.subject_name}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="truncate text-sm font-medium text-fg">
                        <span className="font-mono">{r.subject_code}</span> · {r.subject_name}
                      </p>
                      <p className="truncate text-xs text-fg-muted">
                        {r.department_code} · {r.regulation_code} · Semester {r.semester_number}
                      </p>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {loading && results.length > 0 && <span className="sr-only" role="status">Updating results…</span>}
        </div>
      )}
    </div>
  )
}
