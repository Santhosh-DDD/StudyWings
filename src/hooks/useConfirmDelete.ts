import { useState, type ReactNode } from 'react'
import { useToast } from '../components/ui'

interface Options<T> {
  /** Performs the delete; throw to show an error. */
  remove: (row: T) => Promise<void>
  title: (row: T) => string
  message: (row: T) => ReactNode
  successMessage: (row: T) => string
  onDeleted: (row: T) => void
}

/** State for a ConfirmDialog-driven delete with toast feedback. */
export function useConfirmDelete<T>({ remove, title, message, successMessage, onDeleted }: Options<T>) {
  const { toast } = useToast()
  const [target, setTarget] = useState<T | null>(null)
  const [busy, setBusy] = useState(false)

  async function confirm() {
    if (!target || busy) return
    setBusy(true)
    try {
      await remove(target)
      toast({ tone: 'success', title: successMessage(target) })
      onDeleted(target)
      setTarget(null)
    } catch (err) {
      toast({
        tone: 'error',
        title: 'Could not delete',
        description: err instanceof Error ? err.message : 'Please try again.',
      })
    } finally {
      setBusy(false)
    }
  }

  return {
    request: (row: T) => setTarget(row),
    dialogProps: {
      open: target !== null,
      title: target ? title(target) : '',
      message: target ? message(target) : '',
      confirmLabel: 'Delete',
      tone: 'danger' as const,
      loading: busy,
      onConfirm: () => void confirm(),
      onCancel: () => {
        if (!busy) setTarget(null)
      },
    },
  }
}
