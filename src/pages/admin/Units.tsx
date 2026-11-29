import { ListTree } from 'lucide-react'
import { useState } from 'react'
import { CatalogFilters } from '../../components/CatalogFilters'
import { CrudTable } from '../../components/admin/CrudTable'
import { EntityFormModal } from '../../components/admin/EntityFormModal'
import { UnitTopicsManager } from '../../components/admin/UnitTopicsManager'
import { Button, ConfirmDialog, Input, Modal, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { unitSchema } from '../../lib/academicSchemas'
import { createUnit, deleteUnit, listUnits, updateUnit, type Unit } from '../../services/academic'

const PAGE_SIZE = 10

export default function Units() {
  const { selection, page, query, setLevel, setPage, setQuery } = useCatalogFilters()
  const subjectId = selection.subject
  const list = useAsyncData(
    `units|${subjectId}|${page}|${query}`,
    () => listUnits(subjectId, { page, pageSize: PAGE_SIZE, search: query }),
    { enabled: !!subjectId },
  )
  const [editing, setEditing] = useState<Unit | 'new' | null>(null)
  const [topicsFor, setTopicsFor] = useState<Unit | null>(null)
  const rows = list.data?.rows ?? list.previousData?.rows

  const del = useConfirmDelete<Unit>({
    remove: (u) => deleteUnit(u.id),
    title: (u) => `Delete unit ${u.unit_number}?`,
    message: (u) => (
      <>
        <p>
          This permanently deletes <strong className="text-fg">{u.title}</strong>{' '}
          <strong className="text-fg">and all of its topics</strong>.
        </p>
        <p className="mt-2">Units with published resources or contributor submissions cannot be deleted.</p>
      </>
    ),
    successMessage: (u) => `Deleted unit ${u.unit_number}`,
    onDeleted: () => (rows?.length === 1 && page > 1 ? setPage(page - 1) : list.reload()),
  })

  return (
    <>
      <CrudTable<Unit>
        title="Units and topics"
        description="Units of a subject and the ordered topics in each unit. Topics drive the syllabus and AI practice."
        itemLabel="unit"
        rowLabel={(u) => `${u.unit_number}`}
        filters={<CatalogFilters depth={4} selection={selection} onChange={setLevel} />}
        blockedMessage={subjectId ? undefined : 'Select a department, regulation, semester and subject to manage units.'}
        columns={[
          { key: 'number', header: 'Unit', cell: (u) => <span className="font-medium">Unit {u.unit_number}</span> },
          { key: 'title', header: 'Title', cell: (u) => u.title },
        ]}
        rows={subjectId ? rows : undefined}
        total={list.data?.total ?? list.previousData?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        search={{ value: query, onChange: setQuery, placeholder: 'Search unit titles' }}
        onCreate={() => setEditing('new')}
        onEdit={setEditing}
        onDelete={del.request}
        rowActions={(u) => (
          <Button
            variant="secondary"
            size="md"
            onClick={() => setTopicsFor(u)}
            aria-label={`Manage topics for unit ${u.unit_number}`}
            leftIcon={<ListTree className="size-4" aria-hidden="true" />}
          >
            Topics
          </Button>
        )}
        emptyTitle="No units in this subject"
        emptyDescription="Add units (typically 5) and then their topics."
      />
      {editing && subjectId && (
        <UnitForm
          key={editing === 'new' ? 'new' : editing.id}
          subjectId={subjectId}
          initial={editing === 'new' ? null : editing}
          nextNumber={Math.min(20, Math.max(0, ...(rows ?? []).map((r) => r.unit_number)) + 1)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            list.reload()
          }}
        />
      )}
      <Modal
        open={topicsFor !== null}
        onClose={() => setTopicsFor(null)}
        title={topicsFor ? `Unit ${topicsFor.unit_number} topics` : 'Topics'}
        description={topicsFor?.title}
        size="lg"
      >
        {topicsFor && <UnitTopicsManager key={topicsFor.id} unitId={topicsFor.id} />}
      </Modal>
      <ConfirmDialog {...del.dialogProps} />
    </>
  )
}

function UnitForm({
  subjectId,
  initial,
  nextNumber,
  onClose,
  onSaved,
}: {
  subjectId: string
  initial: Unit | null
  nextNumber: number
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const { submitting, errors, formError, submit } = useFormSubmit()
  const [values, setValues] = useState({
    unit_number: String(initial?.unit_number ?? nextNumber),
    title: initial?.title ?? '',
  })
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }))

  async function onSubmit() {
    const payload = { ...values, subject_id: subjectId }
    const ok = await submit(unitSchema, payload, async () => {
      if (initial) await updateUnit(initial.id, payload)
      else await createUnit(payload)
    })
    if (ok) {
      toast({ tone: 'success', title: initial ? 'Unit updated' : 'Unit created' })
      onSaved()
    }
  }

  return (
    <EntityFormModal
      open
      title={initial ? 'Edit unit' : 'Add unit'}
      submitLabel={initial ? 'Save changes' : 'Create unit'}
      submitting={submitting}
      formError={formError}
      onClose={onClose}
      onSubmit={() => void onSubmit()}
    >
      <Input label="Unit number" type="number" inputMode="numeric" min={1} max={20} value={values.unit_number} onChange={set('unit_number')} error={errors.unit_number} required />
      <Input label="Title" value={values.title} onChange={set('title')} error={errors.title} maxLength={200} hint="e.g. Linear data structures" required />
    </EntityFormModal>
  )
}
