import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface TabItem {
  id: string
  label: ReactNode
  content: ReactNode
  /** Optional count shown next to the label. */
  count?: number
  disabled?: boolean
}

export interface TabsProps {
  items: readonly TabItem[]
  /** Accessible name for the tab list. */
  label: string
  /** Controlled selected tab id (e.g. synced to the URL). */
  value?: string
  defaultValue?: string
  onChange?: (id: string) => void
  className?: string
}

/** WAI-ARIA tabs with arrow-key, Home and End navigation. Scrolls horizontally on narrow screens. */
export function Tabs({ items, label, value, defaultValue, onChange, className }: TabsProps) {
  const baseId = useId()
  const [internal, setInternal] = useState(defaultValue ?? items.find((i) => !i.disabled)?.id ?? '')
  const active = value ?? internal
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())

  function select(id: string) {
    if (value === undefined) setInternal(id)
    onChange?.(id)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const enabled = items.filter((i) => !i.disabled)
    const index = enabled.findIndex((i) => i.id === active)
    let next: TabItem | undefined
    if (e.key === 'ArrowRight') next = enabled[(index + 1) % enabled.length]
    else if (e.key === 'ArrowLeft') next = enabled[(index - 1 + enabled.length) % enabled.length]
    else if (e.key === 'Home') next = enabled[0]
    else if (e.key === 'End') next = enabled[enabled.length - 1]
    if (!next) return
    e.preventDefault()
    select(next.id)
    tabRefs.current.get(next.id)?.focus()
  }

  const activeItem = items.find((i) => i.id === active)

  return (
    <div className={className}>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div
          role="tablist"
          aria-label={label}
          onKeyDown={onKeyDown}
          className="flex min-w-max gap-1 border-b border-border"
        >
          {items.map((item) => {
            const selected = item.id === active
            return (
              <button
                key={item.id}
                ref={(el) => {
                  if (el) tabRefs.current.set(item.id, el)
                  else tabRefs.current.delete(item.id)
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${item.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${item.id}`}
                tabIndex={selected ? 0 : -1}
                disabled={item.disabled}
                onClick={() => select(item.id)}
                className={cn(
                  'focus-ring -mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  selected
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-fg-muted hover:border-border-strong hover:text-fg',
                )}
              >
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs',
                      selected ? 'bg-primary-50 text-primary-700' : 'bg-surface-sunken text-fg-muted',
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
      {activeItem && (
        <div
          role="tabpanel"
          id={`${baseId}-panel-${activeItem.id}`}
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="focus-ring rounded-control pt-4"
        >
          {activeItem.content}
        </div>
      )}
    </div>
  )
}
