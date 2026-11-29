import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { ToastContext, type ToastOptions, type ToastTone } from './toastContext'

interface ToastItem extends Required<Pick<ToastOptions, 'title' | 'tone'>> {
  id: number
  description?: string
}

const MAX_TOASTS = 4

const toneStyles: Record<ToastTone, { box: string; icon: ReactNode }> = {
  success: {
    box: 'border-success-200',
    icon: <CheckCircle2 className="size-5 text-success-600" aria-hidden="true" />,
  },
  error: { box: 'border-danger-200', icon: <AlertCircle className="size-5 text-danger-600" aria-hidden="true" /> },
  warning: {
    box: 'border-warning-200',
    icon: <AlertTriangle className="size-5 text-warning-600" aria-hidden="true" />,
  },
  info: { box: 'border-info-200', icon: <Info className="size-5 text-info-700" aria-hidden="true" /> },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const toast = useCallback(
    ({ title, description, tone = 'info', durationMs }: ToastOptions) => {
      const id = nextId.current++
      setToasts((list) => [...list, { id, title, description, tone }].slice(-MAX_TOASTS))
      const delay = durationMs ?? (tone === 'error' ? 8000 : 5000)
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), delay),
      )
    },
    [dismiss],
  )

  useEffect(() => {
    const map = timers.current
    return () => map.forEach((t) => clearTimeout(t))
  }, [])

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:top-4 sm:right-4 sm:bottom-auto sm:left-auto sm:w-96"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-card border bg-surface p-3 shadow-raised',
              toneStyles[t.tone].box,
            )}
          >
            <div className="pt-0.5">{toneStyles[t.tone].icon}</div>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm font-medium text-fg">{t.title}</p>
              {t.description && <p className="mt-0.5 text-sm text-fg-muted">{t.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="focus-ring -m-1 inline-flex size-9 shrink-0 items-center justify-center rounded-control text-fg-subtle hover:bg-surface-sunken hover:text-fg"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
