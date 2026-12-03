import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'
import { cn } from '../../lib/cn'
import { QUESTION_TYPE_LABELS, type PracticeQuestion } from '../../services/practice'
import { BookmarkButton } from '../BookmarkButton'
import { ReportButton } from '../ReportModal'
import { Badge, Button, Card, type BadgeTone } from '../ui'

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
        <ReportButton
          target="practice_question"
          targetId={q.id}
          itemLabel={`Question ${index}`}
          className="w-full sm:w-auto"
        />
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
    </Card>
  )
}
