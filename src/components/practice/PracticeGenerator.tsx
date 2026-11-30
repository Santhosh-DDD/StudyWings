import { AlertCircle, Gauge, Loader2, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAsyncData } from '../../hooks/useAsyncData'
import {
  generateQuestions,
  getQuota,
  MAX_QUESTION_COUNT,
  PracticeError,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPES,
  type GenerateResult,
  type PracticeErrorCode,
  type QuestionType,
  type Quota,
} from '../../services/practice'
import { Button, buttonClasses, Select, Skeleton } from '../ui'
import { QuestionCard } from './QuestionCard'

const typeOptions = QUESTION_TYPES.map((t) => ({ value: t, label: QUESTION_TYPE_LABELS[t] }))
const countOptions = Array.from({ length: MAX_QUESTION_COUNT }, (_, i) => ({
  value: String(i + 1),
  label: `${i + 1} question${i === 0 ? '' : 's'}`,
}))
const resetFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })

interface PracticeGeneratorProps {
  /** Selected unit ('' when none). */
  unitId: string
  /** Label of the selected unit, shown above the results. */
  unitLabel?: string
  /** Why generation is not possible for the selected unit (e.g. no topics). */
  blockedReason?: string
}

interface ResultState {
  unitId: string
  unitLabel?: string
  result: GenerateResult
}

/** Question type / count picker, generate action, quota and results. Signed-in users only. */
export function PracticeGenerator({ unitId, unitLabel, blockedReason }: PracticeGeneratorProps) {
  const quotaQuery = useAsyncData('practice-quota', getQuota)
  const [quotaUpdate, setQuotaUpdate] = useState<Quota | null>(null)
  const quota = quotaUpdate ?? quotaQuery.data ?? null

  const [questionType, setQuestionType] = useState<QuestionType>('2')
  const [count, setCount] = useState(5)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<PracticeError | null>(null)
  const [results, setResults] = useState<ResultState | null>(null)
  const inFlight = useRef(false)
  const resultsRef = useRef<HTMLDivElement>(null)

  const outOfQuota = quota !== null && quota.remaining === 0
  const canGenerate = !!unitId && !blockedReason && !generating && !outOfQuota

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canGenerate || inFlight.current) return
    inFlight.current = true
    setGenerating(true)
    setError(null)
    try {
      const result = await generateQuestions({ unitId, questionType, count })
      setResults({ unitId, unitLabel, result })
      if (result.quota) setQuotaUpdate(result.quota)
      requestAnimationFrame(() => resultsRef.current?.focus())
    } catch (err) {
      const pe = err instanceof PracticeError ? err : new PracticeError('server_error')
      if (pe.quota) setQuotaUpdate(pe.quota)
      setError(pe)
    } finally {
      inFlight.current = false
      setGenerating(false)
    }
  }

  const visibleResults = results && results.unitId === unitId ? results : null

  return (
    <div className="space-y-5">
      <QuotaBanner quota={quota} loading={quotaQuery.loading && !quota} error={quotaQuery.error} onRetry={quotaQuery.reload} />

      <form onSubmit={handleSubmit} className="space-y-4" aria-describedby={blockedReason ? 'practice-blocked' : undefined}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Question type"
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value as QuestionType)}
            options={typeOptions}
            disabled={generating}
          />
          <Select
            label="Number of questions"
            value={String(count)}
            onChange={(e) => setCount(Number(e.target.value))}
            options={countOptions}
            disabled={generating}
          />
        </div>

        {blockedReason && (
          <p id="practice-blocked" className="flex gap-2 text-sm text-fg-muted">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {blockedReason}
          </p>
        )}

        <Button type="submit" disabled={!canGenerate} loading={generating} className="w-full sm:w-auto">
          {!generating && <Sparkles className="size-4" aria-hidden="true" />}
          {generating ? 'Generating…' : 'Generate questions'}
        </Button>
      </form>

      {generating && <GeneratingNotice longAnswers={questionType !== '2'} />}
      {error && !generating && <PracticeErrorNotice error={error} canRetry={canGenerate} />}

      <div ref={resultsRef} tabIndex={-1} className="space-y-4 outline-none" aria-live="polite">
        {visibleResults && (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold text-fg">
                {visibleResults.result.questions.length} practice question
                {visibleResults.result.questions.length === 1 ? '' : 's'}
                {visibleResults.unitLabel ? ` · ${visibleResults.unitLabel}` : ''}
              </h3>
              {visibleResults.result.cached && (
                <p className="text-sm text-fg-muted">Loaded from saved questions — no generation used.</p>
              )}
            </div>
            <ol className="space-y-4">
              {visibleResults.result.questions.map((q, i) => (
                <li key={q.id}>
                  <QuestionCard question={q} index={i + 1} />
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  )
}

function QuotaBanner({
  quota,
  loading,
  error,
  onRetry,
}: {
  quota: Quota | null
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  if (loading) return <Skeleton className="h-12" />
  if (!quota) {
    return (
      <div className="flex flex-col gap-2 rounded-control border border-border bg-surface-muted p-3 text-sm text-fg-muted sm:flex-row sm:items-center sm:justify-between">
        <span>{error ?? 'Daily limit unavailable.'}</span>
        <Button variant="ghost" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    )
  }
  const empty = quota.remaining === 0
  return (
    <div
      role="status"
      className={`flex gap-3 rounded-control border p-3 text-sm ${
        empty ? 'border-warning-200 bg-warning-50 text-warning-900' : 'border-border bg-surface-muted text-fg'
      }`}
    >
      <Gauge className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        <span className="font-semibold">
          {quota.remaining} of {quota.limit}
        </span>{' '}
        AI generations left today.
        {empty && <> Resets {resetFormat.format(new Date(quota.resets_at))}.</>}{' '}
        <span className="text-fg-muted">Reusing saved questions does not count.</span>
      </p>
    </div>
  )
}

function GeneratingNotice({ longAnswers }: { longAnswers: boolean }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div role="status" className="flex gap-3 rounded-control border border-info-200 bg-info-50 p-4 text-sm text-info-900">
      <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <div>
        <p className="font-medium">Writing questions from this unit's syllabus topics…</p>
        <p>
          {longAnswers ? 'Long-answer questions can take up to a minute or two.' : 'This usually takes under a minute.'}{' '}
          <span className="tabular-nums" aria-hidden="true">
            ({seconds}s)
          </span>
        </p>
      </div>
    </div>
  )
}

const errorTitles: Partial<Record<PracticeErrorCode, string>> = {
  quota_exceeded: 'Daily limit reached',
  no_topics: 'No syllabus topics',
  unit_not_found: 'Unit not found',
  invalid_request: 'Check your choices',
  account_inactive: 'Account deactivated',
  ai_unavailable: 'AI service unavailable',
  generation_failed: 'Generation failed',
  unauthorized: 'Signed out',
  network: 'Connection problem',
}

function PracticeErrorNotice({ error, canRetry }: { error: PracticeError; canRetry: boolean }) {
  const resets = error.quota ? resetFormat.format(new Date(error.quota.resets_at)) : null
  return (
    <div role="alert" className="flex gap-3 rounded-control border border-danger-200 bg-danger-50 p-4 text-sm text-danger-900">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">{errorTitles[error.code] ?? 'Something went wrong'}</p>
        <p>
          {error.message}
          {error.code === 'quota_exceeded' && resets && <> It resets {resets}.</>}
        </p>
        {error.code === 'unauthorized' && (
          <Link to="/login" className={buttonClasses('secondary', 'sm', false, 'mt-2')}>
            Sign in again
          </Link>
        )}
        {canRetry && (error.code === 'generation_failed' || error.code === 'ai_unavailable' || error.code === 'network') && (
          <p className="text-danger-900/80">Press “Generate questions” to try again.</p>
        )}
      </div>
    </div>
  )
}
