import { AlertCircle } from 'lucide-react'
import { Button } from './ui'

/** Inline error panel with an optional retry action. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-card border border-danger-200 bg-danger-50 p-4 text-sm text-danger-900 sm:flex-row sm:items-center"
    >
      <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
      <p className="flex-1">{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}
