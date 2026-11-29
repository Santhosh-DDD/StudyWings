import { FileText, UploadCloud, X } from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { formatBytes } from '../../lib/format'

export interface FileDropzoneProps {
  label: string
  file: File | null
  /** Called with a file that passed client-side checks, or null when cleared. */
  onFileChange: (file: File | null) => void
  /** Allowed MIME types, e.g. ['application/pdf']. */
  acceptMimeTypes?: readonly string[]
  /** Allowed extensions without dot, e.g. ['pdf']. */
  acceptExtensions?: readonly string[]
  maxSizeBytes?: number
  hint?: ReactNode
  /** External error (e.g. from server validation). */
  error?: string
  disabled?: boolean
  /** 0–100 while uploading; null/undefined when idle. */
  progress?: number | null
  id?: string
}

/**
 * Drag-and-drop or click-to-choose single file picker. Client checks are for
 * UX only — the server must validate type and size again.
 */
export function FileDropzone({
  label,
  file,
  onFileChange,
  acceptMimeTypes = [],
  acceptExtensions = [],
  maxSizeBytes,
  hint,
  error,
  disabled = false,
  progress,
  id,
}: FileDropzoneProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const shownError = error ?? localError ?? undefined
  const uploading = progress !== null && progress !== undefined

  const accept = [...acceptMimeTypes, ...acceptExtensions.map((e) => `.${e}`)].join(',') || undefined

  function validate(f: File): string | null {
    const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
    if (acceptExtensions.length && !acceptExtensions.includes(ext)) {
      return `Only ${acceptExtensions.map((e) => `.${e}`).join(', ')} files are allowed.`
    }
    if (acceptMimeTypes.length && !acceptMimeTypes.includes(f.type)) {
      return 'This file type is not allowed.'
    }
    if (maxSizeBytes !== undefined && f.size > maxSizeBytes) {
      return `File is too large. Maximum size is ${formatBytes(maxSizeBytes)}.`
    }
    if (f.size === 0) return 'This file is empty.'
    return null
  }

  function take(f: File | undefined) {
    if (!f) return
    const problem = validate(f)
    setLocalError(problem)
    onFileChange(problem ? null : f)
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    take(e.target.files?.[0])
    e.target.value = '' // allow re-selecting the same file
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setDragging(false)
    if (!disabled && !uploading) take(e.dataTransfer.files?.[0])
  }

  const describedBy = [shownError && `${inputId}-error`, hint && `${inputId}-hint`].filter(Boolean).join(' ') || undefined

  return (
    <div className="space-y-1.5">
      <p id={`${inputId}-label`} className="text-sm font-medium text-fg">
        {label}
      </p>

      {file ? (
        <div className="flex items-center gap-3 rounded-card border border-border bg-surface p-3">
          <FileText className="size-8 shrink-0 text-primary-600" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-fg">{file.name}</p>
            <p className="text-xs text-fg-subtle">{formatBytes(file.size)}</p>
            {uploading && (
              <div className="mt-2">
                <div
                  role="progressbar"
                  aria-label={`Uploading ${file.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                  className="h-2 overflow-hidden rounded-full bg-surface-sunken"
                >
                  <div className="h-full bg-primary-600 transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-xs text-fg-subtle">{Math.round(progress)}% uploaded</p>
              </div>
            )}
          </div>
          {!uploading && (
            <button
              type="button"
              onClick={() => {
                setLocalError(null)
                onFileChange(null)
                inputRef.current?.focus()
              }}
              disabled={disabled}
              aria-label={`Remove ${file.name}`}
              className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-control text-fg-subtle hover:bg-surface-sunken hover:text-fg disabled:opacity-50"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragEnter={(e) => {
            e.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed px-4 py-8 text-center transition-colors',
            'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-600',
            disabled && 'cursor-not-allowed opacity-60',
            shownError
              ? 'border-danger-600 bg-danger-50'
              : dragging
                ? 'border-primary-500 bg-primary-50'
                : 'border-border-strong bg-surface hover:bg-surface-muted',
          )}
        >
          <UploadCloud className="size-8 text-primary-600" aria-hidden="true" />
          <span className="text-sm text-fg">
            <span className="font-medium text-primary-700">Choose a file</span>
            <span className="hidden sm:inline"> or drag it here</span>
          </span>
        </label>
      )}

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        disabled={disabled || uploading}
        onChange={onInputChange}
        aria-labelledby={`${inputId}-label`}
        aria-describedby={describedBy}
        aria-invalid={shownError ? true : undefined}
        className="sr-only"
      />

      {shownError ? (
        <p id={`${inputId}-error`} role="alert" className="text-sm text-danger-700">
          {shownError}
        </p>
      ) : null}
      {hint && (
        <p id={`${inputId}-hint`} className="text-sm text-fg-subtle">
          {hint}
        </p>
      )}
    </div>
  )
}
