import { AlertCircle, Inbox, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { Button, Card, EmptyState, Input, Pagination, Skeleton } from '../ui'

export interface CrudColumn<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  /** Extra classes for the cell (desktop table). */
  className?: string
}

export interface CrudTableProps<T extends { id: string }> {
  title: string
  description?: string
  /** Singular noun used in labels, e.g. "department". */
  itemLabel: string
  /** Accessible name for a row, used in action labels. */
  rowLabel: (row: T) => string
  columns: CrudColumn<T>[]
  rows: T[] | undefined
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  loading: boolean
  error: string | null
  onRetry: () => void
  /** Search (debounced). Omit to hide the search box. */
  search?: { value: string; onChange: (value: string) => void; placeholder: string }
  /** Parent selectors or other filters rendered above the list. */
  filters?: ReactNode
  /** When set, the list is replaced by this prompt (e.g. "Select a department"). */
  blockedMessage?: string
  onCreate?: () => void
  onEdit?: (row: T) => void
  onDelete?: (row: T) => void
  /** Extra per-row actions (rendered before edit/delete). */
  rowActions?: (row: T) => ReactNode
  emptyTitle: string
  emptyDescription?: string
}

/** Reusable admin list: filters, debounced search, responsive table/cards, pagination and row actions. */
export function CrudTable<T extends { id: string }>(props: CrudTableProps<T>) {
  const {
    title,
    description,
    itemLabel,
    rowLabel,
    columns,
    rows,
    total,
    page,
    pageSize,
    onPageChange,
    loading,
    error,
    onRetry,
    search,
    filters,
    blockedMessage,
    onCreate,
    onEdit,
    onDelete,
    rowActions,
    emptyTitle,
    emptyDescription,
  } = props

  useEffect(() => {
    document.title = `${title} · StudyWings`
  }, [title])

  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const hasActions = !!(onEdit || onDelete || rowActions)

  const actions = (row: T) => (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {rowActions?.(row)}
      {onEdit && (
        <Button
          variant="ghost"
          size="md"
          onClick={() => onEdit(row)}
          aria-label={`Edit ${itemLabel} ${rowLabel(row)}`}
          leftIcon={<Pencil className="size-4" aria-hidden="true" />}
        >
          <span className="sr-only sm:not-sr-only">Edit</span>
        </Button>
      )}
      {onDelete && (
        <Button
          variant="ghost"
          size="md"
          onClick={() => onDelete(row)}
          aria-label={`Delete ${itemLabel} ${rowLabel(row)}`}
          className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
          leftIcon={<Trash2 className="size-4" aria-hidden="true" />}
        >
          <span className="sr-only sm:not-sr-only">Delete</span>
        </Button>
      )}
    </div>
  )

  let body: ReactNode
  if (blockedMessage) {
    body = <EmptyState icon={<Inbox />} title={blockedMessage} />
  } else if (error && !rows) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-card border border-danger-200 bg-danger-50 p-4 text-sm text-danger-900 sm:flex-row sm:items-center">
        <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
        <p className="flex-1">{error}</p>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    )
  } else if (loading && !rows) {
    body = (
      <div className="space-y-2" aria-busy="true">
        <span className="sr-only" role="status">
          Loading {itemLabel}s…
        </span>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    )
  } else if (!rows || rows.length === 0) {
    body = (
      <EmptyState
        icon={<Inbox />}
        title={search?.value ? `No ${itemLabel}s match “${search.value}”` : emptyTitle}
        description={search?.value ? 'Try a different search.' : emptyDescription}
        action={
          onCreate && !search?.value ? (
            <Button onClick={onCreate} leftIcon={<Plus className="size-4" aria-hidden="true" />}>
              Add {itemLabel}
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    body = (
      <div className={loading ? 'opacity-60 transition-opacity' : undefined} aria-busy={loading || undefined}>
        {/* Desktop / tablet table */}
        <Card padding="none" className="hidden overflow-hidden md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-xs font-semibold tracking-wide text-fg-subtle uppercase">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className="px-4 py-3">
                    {c.header}
                  </th>
                ))}
                {hasActions && (
                  <th scope="col" className="px-4 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-surface-muted">
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-3 align-middle text-fg ${c.className ?? ''}`}>
                      {c.cell(row)}
                    </td>
                  ))}
                  {hasActions && <td className="px-2 py-1.5">{actions(row)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        {/* Phone cards */}
        <ul className="space-y-2 md:hidden">
          {rows.map((row) => (
            <li key={row.id}>
              <Card padding="sm">
                <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 text-sm">
                  {columns.map((c) => (
                    <div key={c.key} className="contents">
                      <dt className="text-fg-subtle">{c.header}</dt>
                      <dd className="min-w-0 break-words text-fg">{c.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
                {hasActions && <div className="mt-2 border-t border-border pt-2">{actions(row)}</div>}
              </Card>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-fg">{title}</h1>
          {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
        </div>
        {onCreate && (
          <Button
            onClick={onCreate}
            disabled={!!blockedMessage}
            leftIcon={<Plus className="size-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Add {itemLabel}
          </Button>
        )}
      </div>

      {filters}

      {search && !blockedMessage && <SearchBox {...search} itemLabel={itemLabel} />}

      {error && rows && (
        <p role="alert" className="text-sm text-danger-700">
          {error}{' '}
          <button type="button" onClick={onRetry} className="focus-ring rounded font-medium underline">
            Retry
          </button>
        </p>
      )}

      {body}

      {!blockedMessage && rows && rows.length > 0 && (
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <p className="text-sm text-fg-subtle" aria-live="polite">
            Showing {from}–{to} of {total}
          </p>
          <Pagination page={page} pageCount={pageCount} onPageChange={onPageChange} label={`${title} pages`} />
        </div>
      )}
    </div>
  )
}

function SearchBox({
  value,
  onChange,
  placeholder,
  itemLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  itemLabel: string
}) {
  const [text, setText] = useState(value)
  const debounced = useDebouncedValue(text, 350)

  useEffect(() => {
    if (debounced.trim() !== value) onChange(debounced)
    // Only react to the debounced text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  return (
    <div className="relative max-w-md">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-fg-subtle"
        aria-hidden="true"
      />
      <Input
        label={`Search ${itemLabel}s`}
        hideLabel
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        maxLength={100}
        className="pl-9"
      />
    </div>
  )
}
