import { ChevronDown, ChevronUp, Flag, Sparkles } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { cn } from '../../lib/cn'
import { QUESTION_TYPE_LABELS, reportQuestion, type PracticeQuestion } from '../../services/practice'
import { BookmarkButton } from '../BookmarkButton'
import { Badge, Button, Card, Modal, Textarea, useToast, type BadgeTone } from '../ui'

const difficultyTone: Record<PracticeQuestion['difficulty'], BadgeTone> = {
  easy: 'success',
  medium: 'warning',
  hard: 'danger',
}

/** Model answers are plain text; drop stray Markdown markers if the model adds them. */
function cleanText(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .trim()
}

interface QuestionCardProps {
  question: PracticeQuestion
  /** 1-based position in the list. */
  index: number
}

export function QuestionCard({ question: q, index }: QuestionCardProps) {
  const [showAnswer, setShowAnswer] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reported, setReported] = useState(false)
  const answerId = useId()

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-fg-subtle">Q{index}</span>
        <Badge tone="info">
          <Sparkles className="size-3.5" aria-hidden="true" />
          AI-generated
        </Badge>
        <Badge tone={difficultyTone[q.difficulty]} className="capitalize">
          {q.difficulty}
        </Badge>
        <Badge tone="neutral">{QUESTION_TYPE_LABELS[q.question_type]}</Badge>
        <BookmarkButton target="practice_question" id={q.id} label={`question ${index}`} className="ml-auto" />
      </div>

      <p className="text-base font-medium whitespace-pre-line text-fg">{cleanText(q.question)}</p>
      <p className="text-sm text-fg-muted">
        <span className="font-medium text-fg-subtle">Topic:</span> {q.topic}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="secondary"
          onClick={() => setShowAnswer((v) => !v)}
          aria-expanded={showAnswer}
          aria-controls={answerId}
          className="w-full sm:w-auto"
        >
          {showAnswer ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
          {showAnswer ? 'Hide model answer' : 'Show model answer'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => setReportOpen(true)}
          disabled={reported}
          className="w-full sm:w-auto"
        >
          <Flag className="size-4" aria-hidden="true" />
          {reported ? 'Reported' : 'Report'}
        </Button>
      </div>

      <div
        id={answerId}
        hidden={!showAnswer}
        className={cn('rounded-control border border-border bg-surface-muted p-4')}
      >
        <h4 className="text-sm font-semibold text-fg">Model answer</h4>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-fg">{cleanText(q.model_answer)}</p>
        <p className="mt-3 text-xs text-fg-subtle">
          AI-generated answers can contain mistakes. Check them against your notes and textbook.
        </p>
      </div>

      <ReportQuestionModal
        open={reportOpen}
        questionId={q.id}
        onClose={() => setReportOpen(false)}
        onReported={() => {
          setReported(true)
          setReportOpen(false)
        }}
      />
    </Card>
  )
}

function ReportQuestionModal({
  open,
  questionId,
  onClose,
  onReported,
}: {
  open: boolean
  questionId: string
  onClose: () => void
  onReported: () => void
}) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [details, setDetails] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const formId = useId()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    if (details.trim().length > 2000) {
      setError('Use at most 2000 characters.')
      return
    }
    setSending(true)
    setError(null)
    try {
      await reportQuestion(questionId, details)
      toast({ tone: 'success', title: 'Report sent', description: 'An administrator will review this question.' })
      setDetails('')
      onReported()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your report. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!sending}
      title="Report a wrong AI answer"
      description="Tell us what is incorrect so an administrator can review it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={sending} disabled={!session}>
            {sending ? 'Sending…' : 'Send report'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate>
        <Textarea
          label="What is wrong?"
          optional
          rows={4}
          maxLength={2000}
          showCount
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          error={error ?? undefined}
        />
      </form>
    </Modal>
  )
}
