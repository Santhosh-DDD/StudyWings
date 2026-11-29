import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface ModalProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Action buttons. Stacks full-width on phones. */
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** 'drawer-left' renders a full-height side panel (mobile navigation). */
  placement?: 'center' | 'drawer-left'
  /** When false, Esc and backdrop clicks do not close (e.g. while saving). */
  dismissible?: boolean
  /** Hide the title visually but keep it for screen readers. */
  hideTitle?: boolean
}

const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const

/**
 * Accessible modal built on the native <dialog> element: focus is trapped,
 * the page behind is inert, and focus returns to the trigger on close.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  placement = 'center',
  dismissible = true,
  hideTitle = false,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
    }
  }, [open])

  const drawer = placement === 'drawer-left'

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault()
        if (dismissible) onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose()
      }}
      className={cn(
        'bg-surface p-0 text-fg shadow-overlay',
        drawer
          ? 'm-0 h-dvh max-h-dvh w-[min(20rem,85vw)] max-w-none rounded-none'
          : cn('m-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] rounded-panel', sizes[size]),
      )}
    >
      {open && (
        <div className={cn('flex flex-col', drawer ? 'h-full' : 'max-h-[calc(100dvh-2rem)]')}>
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
            <div className={cn('min-w-0 pt-1.5', hideTitle && 'sr-only')}>
              <h2 id={titleId} className="text-lg font-semibold text-fg">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-sm text-fg-muted">
                  {description}
                </p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="focus-ring -mr-2 ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-control text-fg-subtle hover:bg-surface-sunken hover:text-fg"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            )}
          </div>
          {children && <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>}
          {footer && (
            <div className="flex flex-col-reverse gap-2 border-t border-border px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  )
}
