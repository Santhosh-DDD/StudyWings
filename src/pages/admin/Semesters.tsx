import { useState } from 'react'
import { CatalogFilters } from '../../components/CatalogFilters'
import { CrudTable } from '../../components/admin/CrudTable'
import { EntityFormModal } from '../../components/admin/EntityFormModal'
import { ConfirmDialog, Select, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { semesterSchema } from '../../lib/academicSchemas'
import {
  createSemester,
  deleteSemester,
  listSemesters,
  updateSemester,
  type Semester,
} from '../../services/academic'

const PAGE_SIZE = 12
const NUMBER_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `Semester ${i + 1}` }))

export default function Semesters() {
  const { selection, page, setLevel, setPage } = useCatalogFilters()
  const regulationId = selection.regulation
  const list = useAsyncData(
    `semesters|${regulationId}|${page}`,
    () => listSemesters(regulationId, { page, pageSize: PAGE_SIZE }),
    { enabled: !!regulationId },
  )
  const [editing, setEditing] = useState<Semester | 'new' | null>(null)
  const rows = list.data?.rows ?? list.previousData?.rows

  const del = useConfirmDelete<Semester>({
    remove: (s) => deleteSemester(s.id),
    title: (s) => `Delete semester ${s.number}?`,
    message: () => 'This permanently deletes the semester. Semesters that still have subjects cannot be deleted.',
    successMessage: (s) => `Deleted semester ${s.number}`,
    onDeleted: () => (rows?.length === 1 && page > 1 ? setPage(page - 1) : list.reload()),
  })

  return (
    <>
      <CrudTable<Semester>
        title="Semesters"
        description="Semesters within a regulation."
        itemLabel="semester"
        rowLabel={(s) => String(s.number)}
        filters={<CatalogFilters depth={2} selection={selection} onChange={setLevel} />}
        blockedMessage={regulationId ? undefined : 'Select a department and regulation to manage semesters.'}
        columns={[{ key: 'number', header: 'Semester', cell: (s) => <span className="font-medium">Semester {s.number}</span> }]}
        rows={regulationId ? rows : undefined}
        total={list.data?.total ?? list.previousData?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        onCreate={() => setEditing('new')}
        onEdit={setEditing}
        onDelete={del.request}
        emptyTitle="No semesters in this regulation"
        emptyDescription="Add semesters 1 to 8 (or as many as the regulation has)."
      />
      {editing && regulationId && (
        <SemesterForm
          key={editing === 'new' ? 'new' : editing.id}
          regulationId={regulationId}
          initial={editing === 'new' ? null : editing}
          existing={(rows ?? []).map((r) => r.number)}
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

function SemesterForm({
  regulationId,
  initial,
  existing,
  onClose,
  onSaved,
}: {
  regulationId: string
  initial: Semester | null
  existing: number[]
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const { submitting, errors, formError, submit } = useFormSubmit()
  const firstFree = NUMBER_OPTIONS.find((o) => !existing.includes(Number(o.value)))?.value ?? ''
  const [number, setNumber] = useState(initial ? String(initial.number) : firstFree)

  async function onSubmit() {
    const payload = { regulation_id: regulationId, number }
    const ok = await submit(semesterSchema, payload, async () => {
      if (initial) await updateSemester(initial.id, payload)
      else await createSemester(payload)
    })
    if (ok) {
      toast({ tone: 'success', title: initial ? 'Semester updated' : 'Semester created' })
      onSaved()
    }
  }

  return (
    <EntityFormModal
      open
      title={initial ? 'Edit semester' : 'Add semester'}
      submitLabel={initial ? 'Save changes' : 'Create semester'}
      submitting={submitting}
      formError={formError}
      onClose={onClose}
      onSubmit={() => void onSubmit()}
    >
      <Select
        label="Semester number"
        value={number}
        onChange={(e) => setNumber(e.target.value)}
        placeholder="Select a number"
        options={NUMBER_OPTIONS.map((o) => ({
          ...o,
          label: existing.includes(Number(o.value)) && o.value !== String(initial?.number) ? `${o.label} (exists)` : o.label,
        }))}
        error={errors.number}
      />
    </EntityFormModal>
  )
}
