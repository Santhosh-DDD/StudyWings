import { FileSearch, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { CatalogFilters } from '../components/CatalogFilters'
import { ErrorState } from '../components/ErrorState'
import { PublicPage } from '../components/PublicPage'
import { ResourceCard } from '../components/ResourceCard'
import { Button, Card, EmptyState, Pagination, Select, Skeleton } from '../components/ui'
import { useAsyncData } from '../hooks/useAsyncData'
import { useCatalogFilters, type CatalogLevel } from '../hooks/useCatalogFilters'
import { isResourceType, listResources, RESOURCE_TYPE_LABELS, RESOURCE_TYPES } from '../services/browse'

const PAGE_SIZE = 12

const ALL_LABELS: Record<CatalogLevel, string> = {
  department: 'All departments',
  regulation: 'All regulations',
  semester: 'All semesters',
  subject: 'All subjects',
  unit: 'All units',
}

/** Filterable list of published resources. Every filter is kept in the URL. */
export default function BrowseResources() {
  const { selection, page, setLevel, setPage } = useCatalogFilters()
  const [params, setParams] = useSearchParams()
  const typeParam = params.get('type')
  const type = isResourceType(typeParam) ? typeParam : undefined

  function setType(value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set('type', value)
        else next.delete('type')
        next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  const filterKey = [selection.department, selection.regulation, selection.semester, selection.subject, selection.unit, type ?? '', page].join('|')
  const list = useAsyncData(`browse|${filterKey}`, () =>
    listResources({
      departmentId: selection.department || undefined,
      regulationId: selection.regulation || undefined,
      semesterId: selection.semester || undefined,
      subjectId: selection.subject || undefined,
      unitId: selection.unit || undefined,
      type,
      page,
      pageSize: PAGE_SIZE,
    }),
  )
  const data = list.data ?? list.previousData
  const hasFilters = !!(selection.department || type)

  let body
  if (list.error && !data) body = <ErrorState message={list.error} onRetry={list.reload} />
  else if (!data)
    body = (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <span className="sr-only" role="status">
          Loading resources…
        </span>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    )
  else if (data.rows.length === 0)
    body = (
      <EmptyState
        icon={<FileSearch />}
        title={hasFilters ? 'No resources match these filters' : 'No resources published yet'}
        description={
          hasFilters ? 'Try removing a filter or choosing a different unit.' : 'Approved notes, PYQs and syllabus documents will appear here.'
        }
      />
    )
  else
    body = (
      <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${list.loading ? 'opacity-60' : ''}`} aria-busy={list.loading || undefined}>
        {data.rows.map((r) => (
          <li key={r.id}>
            <ResourceCard resource={r} showSubject />
          </li>
        ))}
      </ul>
    )

  return (
    <PublicPage
      title="Browse resources"
      heading="Browse resources"
      description="Filter approved notes, previous-year questions and syllabus documents."
    >
      <Card>
        <div className="space-y-3">
          <CatalogFilters depth={5} selection={selection} onChange={setLevel} allLabel={(l) => ALL_LABELS[l]} />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Select
              label="Type"
              value={type ?? ''}
              onChange={(e) => setType(e.target.value)}
              placeholder="All types"
              options={RESOURCE_TYPES.map((t) => ({ value: t, label: RESOURCE_TYPE_LABELS[t] }))}
              containerClassName="sm:w-56"
            />
            {hasFilters && (
              <Button
                variant="ghost"
                onClick={() => setParams(new URLSearchParams(), { replace: true })}
                leftIcon={<X className="size-4" aria-hidden="true" />}
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>
      </Card>

      {data && data.rows.length > 0 && (
        <p className="text-sm text-fg-subtle" aria-live="polite">
          {data.total} {data.total === 1 ? 'resource' : 'resources'}
        </p>
      )}
      {list.error && data && <ErrorState message={list.error} onRetry={list.reload} />}
      {body}
      {data && (
        <Pagination page={page} pageCount={Math.ceil(data.total / PAGE_SIZE)} onPageChange={setPage} label="Resource pages" />
      )}
    </PublicPage>
  )
}
