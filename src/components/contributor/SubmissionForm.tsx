import { AlertCircle, FileText } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { CATALOG_LEVELS, type CatalogLevel, type CatalogSelection } from '../../hooks/useCatalogFilters'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { formatBytes } from '../../lib/format'
import { MAX_UPLOAD_BYTES, PDF_MIME } from '../../lib/pdfFile'
import { submissionSchema, type SubmissionFormValues } from '../../lib/submissionSchemas'
import { ServiceError } from '../../services/academic'
import { RESOURCE_TYPE_LABELS, RESOURCE_TYPES, type ResourceType } from '../../services/browse'
import { getUploadLimitBytes } from '../../services/submissions'
import { CatalogFilters } from '../CatalogFilters'
import { Button, FileDropzone, Input, Select, Textarea } from '../ui'

const TYPE_HINTS: Record<ResourceType, string> = {
  notes: 'Lecture notes or study material for one unit.',
  pyq: 'A previous-year question paper for one unit.',
  syllabus: 'The official syllabus document for the whole subject.',
}

interface SubmissionFormProps {
  initial?: SubmissionFormValues
  /** Edit mode: the PDF is optional (keeps the current file when empty). */
  currentFile?: { label: string; size: number }
  submitLabel: string
  onSubmit: (values: SubmissionFormValues, file: File | null, onProgress: (pct: number) => void) => Promise<void>
  onCancel?: () => void
}

const MISSING_FILE = 'Choose a PDF file to upload.'

const EMPTY: SubmissionFormValues = {
  title: '',
  description: '',
  department: '',
  regulation: '',
  semester: '',
  subject: '',
  unit: '',
  resource_type: 'notes',
}

/** Upload / edit form: metadata, cascading catalog selection, type and PDF file. */
export function SubmissionForm({ initial, currentFile, submitLabel, onSubmit, onCancel }: SubmissionFormProps) {
  const uploadLimitQuery = useAsyncData('upload-limit', getUploadLimitBytes)
  const uploadLimit = uploadLimitQuery.data ?? MAX_UPLOAD_BYTES
  const [values, setValues] = useState<SubmissionFormValues>(initial ?? EMPTY)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const { submitting, errors, formError, submit } = useFormSubmit()
  const [fileError, setFileError] = useState<string | undefined>()

  const type = values.resource_type as ResourceType
  const selection: CatalogSelection = {
    department: values.department,
    regulation: values.regulation,
    semester: values.semester,
    subject: values.subject,
    unit: values.unit,
  }

  function setLevel(level: CatalogLevel, value: string) {
    setValues((v) => {
      const next = { ...v, [level]: value }
      for (const deeper of CATALOG_LEVELS.slice(CATALOG_LEVELS.indexOf(level) + 1)) next[deeper] = ''
      return next
    })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const missingFile = !currentFile && !file
    setFileError(missingFile ? MISSING_FILE : undefined)
    await submit(submissionSchema, values, async () => {
      if (missingFile) throw new ServiceError(MISSING_FILE, { field: 'file' })
      setProgress(file ? 0 : null)
      try {
        await onSubmit(values, file, setProgress)
      } finally {
        setProgress(null)
      }
    })
  }

  const fileFieldError = errors.file ?? fileError

  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
      {formError && (
        <div role="alert" className="flex gap-2 rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{formError}</p>
        </div>
      )}

      <Input
        label="Title"
        value={values.title}
        onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))}
        error={errors.title}
        maxLength={200}
        hint="e.g. Unit 2 — Stacks and queues (handwritten notes)"
        required
      />
      <Textarea
        label="Description"
        optional
        value={values.description}
        onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
        error={errors.description}
        maxLength={2000}
        showCount
        rows={3}
      />

      <Select
        label="Resource type"
        value={values.resource_type}
        onChange={(e) =>
          setValues((v) => ({ ...v, resource_type: e.target.value as ResourceType, unit: e.target.value === 'syllabus' ? '' : v.unit }))
        }
        options={RESOURCE_TYPES.map((t) => ({ value: t, label: RESOURCE_TYPE_LABELS[t] }))}
        error={errors.resource_type}
        hint={TYPE_HINTS[type]}
        containerClassName="sm:max-w-xs"
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-fg">Where does it belong?</legend>
        <CatalogFilters
          depth={type === 'syllabus' ? 4 : 5}
          selection={selection}
          onChange={setLevel}
          errors={{
            department: errors.department,
            regulation: errors.regulation,
            semester: errors.semester,
            subject: errors.subject,
            unit: errors.unit,
          }}
        />
      </fieldset>

      {currentFile && !file && (
        <div className="flex items-center gap-3 rounded-card border border-border bg-surface-muted p-3 text-sm">
          <FileText className="size-6 shrink-0 text-primary-600" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            Current file: <span className="font-medium text-fg">{currentFile.label}</span>{' '}
            <span className="text-fg-subtle">({formatBytes(currentFile.size)})</span>
          </p>
        </div>
      )}
      <FileDropzone
        label={currentFile ? 'Replace PDF (optional)' : 'PDF file'}
        file={file}
        onFileChange={(f) => {
          setFile(f)
          setFileError(undefined)
        }}
        acceptMimeTypes={[PDF_MIME]}
        acceptExtensions={['pdf']}
        maxSizeBytes={uploadLimit}
        hint={`PDF only, up to ${Math.round(uploadLimit / (1024 * 1024))} MB. Make sure you have the right to share it.`}
        error={fileFieldError}
        progress={progress}
        disabled={submitting}
      />

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={submitting}>
          {submitting ? (progress !== null && progress < 100 ? `Uploading ${progress}%…` : 'Saving…') : submitLabel}
        </Button>
      </div>
    </form>
  )
}
