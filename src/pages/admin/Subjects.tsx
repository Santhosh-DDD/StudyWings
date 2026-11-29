import { useState } from 'react'
import { CatalogFilters } from '../../components/CatalogFilters'
import { CrudTable } from '../../components/admin/CrudTable'
import { EntityFormModal } from '../../components/admin/EntityFormModal'
import { ConfirmDialog, Input, Textarea, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { subjectSchema } from '../../lib/academicSchemas'
import { createSubject, deleteSubject, listSubjects, updateSubject, type Subject } from '../../services/academic'

const PAGE_SIZE = 10

export default function Subjects() {
  const { selection, page, query, setLevel, setPage, setQuery } = useCatalogFilters()
  const semesterId = selection.semester
  const list = useAsyncData(
    `subjects|${semesterId}|${page}|${query}`,
    () => listSubjects(semesterId, { page, pageSize: PAGE_SIZE, search: query }),
    { enabled: !!semesterId },
  )
  const [editing, setEditing] = useState<Subject | 'new' | null>(null)
  const rows = list.data?.rows ?? list.previousData?.rows

  const del = useConfirmDelete<Subject>({
    remove: (s) => deleteSubject(s.id),
    title: (s) => `Delete ${s.code}?`,
    message: (s) => (
      <>
        <p>
          This permanently deletes <strong className="text-fg">{s.name}</strong>{' '}
          <strong className="text-fg">including all of its units and unit topics</strong>.
        </p>
        <p className="mt-2">Subjects with published resources or contributor submissions cannot be deleted.</p>
      </>
    ),
    successMessage: (s) => `Deleted ${s.code}`,
    onDeleted: () => (rows?.length === 1 && page > 1 ? setPage(page - 1) : list.reload()),
  })

  return (
    <>
      <CrudTable<Subject>
        title="Subjects"
        description="Subjects offered in a semester."
        itemLabel="subject"
        rowLabel={(s) => s.code}
        filters={<CatalogFilters depth={3} selection={selection} onChange={setLevel} />}
        blockedMessage={semesterId ? undefined : 'Select a department, regulation and semester to manage subjects.'}
        columns={[
          { key: 'code', header: 'Code', cell: (s) => <span className="font-mono text-sm font-medium">{s.code}</span> },
          { key: 'name', header: 'Name', cell: (s) => s.name },
          { key: 'credits', header: 'Credits', cell: (s) => s.credits ?? '—' },
        ]}
        rows={semesterId ? rows : undefined}
        total={list.data?.total ?? list.previousData?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        search={{ value: query, onChange: setQuery, placeholder: 'Search by code or name' }}
        onCreate={() => setEditing('new')}
        onEdit={setEditing}
        onDelete={del.request}
        emptyTitle="No subjects in this semester"
        emptyDescription="Add the subjects taught in this semester."
      />
      {editing && semesterId && (
        <SubjectForm
          key={editing === 'new' ? 'new' : editing.id}
          semesterId={semesterId}
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            list.reload()
          }}
        />
      )}
      <ConfirmDialog {...del.dialogProps} />
    </>
  )
}

function SubjectForm({
  semesterId,
  initial,
  onClose,
  onSaved,
}: {
  semesterId: string
  initial: Subject | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const { submitting, errors, formError, submit } = useFormSubmit()
  const [values, setValues] = useState({
    code: initial?.code ?? '',
    name: initial?.name ?? '',
    credits: initial?.credits !== null && initial?.credits !== undefined ? String(initial.credits) : '',
    description: initial?.description ?? '',
  })
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }))

  async function onSubmit() {
    const payload = { ...values, semester_id: semesterId }
    const ok = await submit(subjectSchema, payload, async () => {
      if (initial) await updateSubject(initial.id, payload)
      else await createSubject(payload)
    })
    if (ok) {
      toast({ tone: 'success', title: initial ? 'Subject updated' : 'Subject created' })
      onSaved()
    }
  }

  return (
    <EntityFormModal
      open
      title={initial ? 'Edit subject' : 'Add subject'}
      submitLabel={initial ? 'Save changes' : 'Create subject'}
      submitting={submitting}
      formError={formError}
      onClose={onClose}
      onSubmit={() => void onSubmit()}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <Input label="Code" value={values.code} onChange={set('code')} error={errors.code} maxLength={32} hint="e.g. CS3301" autoComplete="off" required />
        <Input label="Credits" optional type="number" inputMode="decimal" step="0.5" min={0} max={30} value={values.credits} onChange={set('credits')} error={errors.credits} />
      </div>
      <Input label="Name" value={values.name} onChange={set('name')} error={errors.name} maxLength={200} required />
      <Textarea label="Description" optional value={values.description} onChange={set('description')} error={errors.description} maxLength={4000} showCount rows={3} />
    </EntityFormModal>
  )
}
