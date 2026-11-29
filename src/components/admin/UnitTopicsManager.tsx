import { AlertCircle, ArrowDown, ArrowUp, Check, ListTree, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import { topicTitleSchema } from '../../lib/academicSchemas'
import {
  createTopic,
  deleteTopic,
  listTopics,
  MAX_TOPICS_PER_UNIT,
  reorderTopics,
  updateTopic,
  type UnitTopic,
} from '../../services/academic'
import { Button, ConfirmDialog, EmptyState, Input, Skeleton, useToast } from '../ui'

/** Ordered topic list for one unit: add, rename, delete and move up/down (atomic reorder). */
export function UnitTopicsManager({ unitId }: { unitId: string }) {
  const { toast } = useToast()
  const topics = useAsyncData(`topics|${unitId}`, () => listTopics(unitId))
  const list = topics.data ?? topics.previousData
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [editError, setEditError] = useState<string | undefined>()
  const [newTitle, setNewTitle] = useState('')
  const [addError, setAddError] = useState<string | undefined>()

  const del = useConfirmDelete<UnitTopic>({
    remove: (t) => deleteTopic(t.id),
    title: () => 'Delete topic?',
    message: (t) => (
      <p>
        This permanently deletes <strong className="text-fg">{t.title}</strong>. The remaining topics keep their
        order.
      </p>
    ),
    successMessage: () => 'Topic deleted',
    onDeleted: () => topics.reload(),
  })

  async function guarded(action: () => Promise<void>, failTitle: string) {
    if (busy) return false
    setBusy(true)
    try {
      await action()
      return true
    } catch (err) {
      toast({ tone: 'error', title: failTitle, description: err instanceof Error ? err.message : undefined })
      return false
    } finally {
      setBusy(false)
      topics.reload()
    }
  }

  async function move(index: number, delta: -1 | 1) {
    if (!list) return
    const target = index + delta
    if (target < 0 || target >= list.length) return
    const ids = list.map((t) => t.id)
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    await guarded(() => reorderTopics(unitId, ids), 'Could not reorder topics')
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const parsed = topicTitleSchema.safeParse(newTitle)
    if (!parsed.success) {
      setAddError(parsed.error.issues[0]?.message)
      return
    }
    if ((list?.length ?? 0) >= MAX_TOPICS_PER_UNIT) {
      setAddError(`A unit can have at most ${MAX_TOPICS_PER_UNIT} topics.`)
      return
    }
    setAddError(undefined)
    const nextPosition = Math.max(0, ...(list ?? []).map((t) => t.position)) + 1
    const ok = await guarded(() => createTopic(unitId, newTitle, nextPosition).then(() => undefined), 'Could not add topic')
    if (ok) setNewTitle('')
  }

  async function saveEdit(id: string) {
    const parsed = topicTitleSchema.safeParse(editText)
    if (!parsed.success) {
      setEditError(parsed.error.issues[0]?.message)
      return
    }
    const ok = await guarded(() => updateTopic(id, editText).then(() => undefined), 'Could not rename topic')
    if (ok) {
      setEditingId(null)
      setEditError(undefined)
    }
  }

  let content
  if (topics.error && !list) {
    content = (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-card border border-danger-200 bg-danger-50 p-4 text-sm text-danger-900 sm:flex-row sm:items-center">
        <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
        <p className="flex-1">{topics.error}</p>
        <Button variant="secondary" onClick={topics.reload}>
          Try again
        </Button>
      </div>
    )
  } else if (!list) {
    content = (
      <div className="space-y-2">
        <span className="sr-only" role="status">
          Loading topics…
        </span>
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    )
  } else if (list.length === 0) {
    content = (
      <EmptyState
        icon={<ListTree />}
        title="No topics yet"
        description="Add the topics covered in this unit, in teaching order."
      />
    )
  } else {
    content = (
      <ol className="divide-y divide-border rounded-card border border-border" aria-busy={busy || undefined}>
        {list.map((t, i) => (
          <li key={t.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-semibold text-primary-700">
              {i + 1}
            </span>
            {editingId === t.id ? (
              <form
                className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-start"
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveEdit(t.id)
                }}
              >
                <Input
                  label={`Rename topic ${i + 1}`}
                  hideLabel
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  error={editError}
                  maxLength={300}
                  autoFocus
                  containerClassName="flex-1"
                />
                <div className="flex gap-1">
                  <Button type="submit" loading={busy} leftIcon={<Check className="size-4" aria-hidden="true" />}>
                    Save
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEditingId(null)
                      setEditError(undefined)
                    }}
                    disabled={busy}
                    aria-label="Cancel rename"
                    leftIcon={<X className="size-4" aria-hidden="true" />}
                  />
                </div>
              </form>
            ) : (
              <>
                <p className="min-w-0 flex-1 text-sm break-words text-fg">{t.title}</p>
                <div className="flex shrink-0 flex-wrap gap-1">
                  <Button
                    variant="ghost"
                    onClick={() => void move(i, -1)}
                    disabled={busy || i === 0}
                    aria-label={`Move “${t.title}” up`}
                    leftIcon={<ArrowUp className="size-4" aria-hidden="true" />}
                  />
                  <Button
                    variant="ghost"
                    onClick={() => void move(i, 1)}
                    disabled={busy || i === list.length - 1}
                    aria-label={`Move “${t.title}” down`}
                    leftIcon={<ArrowDown className="size-4" aria-hidden="true" />}
                  />
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEditingId(t.id)
                      setEditText(t.title)
                      setEditError(undefined)
                    }}
                    disabled={busy}
                    aria-label={`Rename “${t.title}”`}
                    leftIcon={<Pencil className="size-4" aria-hidden="true" />}
                  />
                  <Button
                    variant="ghost"
                    onClick={() => del.request(t)}
                    disabled={busy}
                    aria-label={`Delete “${t.title}”`}
                    className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
                    leftIcon={<Trash2 className="size-4" aria-hidden="true" />}
                  />
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
    )
  }

  return (
    <div className="space-y-4">
      {content}
      {topics.error && list && (
        <p role="alert" className="text-sm text-danger-700">
          {topics.error}
        </p>
      )}
      <form onSubmit={(e) => void add(e)} noValidate className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <Input
          label="New topic"
          hideLabel
          placeholder="Add a topic, e.g. Singly linked lists"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          error={addError}
          maxLength={300}
          containerClassName="flex-1"
          disabled={!list}
        />
        <Button type="submit" loading={busy && !editingId} disabled={!list} leftIcon={<Plus className="size-4" aria-hidden="true" />}>
          Add topic
        </Button>
      </form>
      <ConfirmDialog {...del.dialogProps} />
    </div>
  )
}
