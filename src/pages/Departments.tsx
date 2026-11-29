import { Building2, ChevronRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState } from '../components/ErrorState'
import { PublicPage } from '../components/PublicPage'
import { Card, EmptyState, Input, Pagination, Skeleton } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import { useCatalogFilters } from '../hooks/useCatalogFilters'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { listDepartments } from '../services/browse'

const PAGE_SIZE = 12

export default function Departments() {
  const { page, query, setPage, setQuery } = useCatalogFilters()
  const [text, setText] = useState(query)
  const debounced = useDebouncedValue(text, 350)
  useEffect(() => {
    if (debounced.trim() !== query) setQuery(debounced)
    // react only to debounced input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  const list = useAsyncData(`pub-departments|${page}|${query}`, () => listDepartments(page, PAGE_SIZE, query))
  const data = list.data ?? list.previousData

  let body
  if (list.error && !data) body = <ErrorState message={list.error} onRetry={list.reload} />
  else if (!data)
    body = (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        <span className="sr-only" role="status">
          Loading departments…
        </span>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    )
  else if (data.rows.length === 0)
    body = (
      <EmptyState
        icon={<Building2 />}
        title={query ? `No departments match “${query}”` : 'No departments yet'}
        description={query ? 'Try a different search.' : 'Departments will appear here once they are added.'}
      />
    )
  else
    body = (
      <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${list.loading ? 'opacity-60' : ''}`}>
        {data.rows.map((d) => (
          <li key={d.id}>
            <Link to={`/departments/${d.id}`} className="focus-ring block h-full rounded-card">
              <Card interactive className="flex h-full items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-600">
                  <Building2 className="size-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-semibold text-primary-700">{d.code}</p>
                  <h2 className="font-semibold break-words text-fg">{d.name}</h2>
                  {d.description && <p className="mt-1 line-clamp-2 text-sm text-fg-muted">{d.description}</p>}
                </div>
                <ChevronRight className="mt-1 size-5 shrink-0 text-fg-subtle" aria-hidden="true" />
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    )

  return (
    <PublicPage
      title="Departments"
      heading="Departments"
      description="Choose your department to see its regulations, semesters and subjects."
    >
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
        <Input
          label="Search departments"
          hideLabel
          type="search"
          placeholder="Search by name or code"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={100}
          className="pl-9"
        />
      </div>
      {body}
      {data && (
        <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onPageChange={setPage} label="Department pages" />
      )}
    </PublicPage>
  )
}
