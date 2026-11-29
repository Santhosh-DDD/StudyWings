import { useState } from 'react'
import { CatalogFilters } from '../../components/CatalogFilters'
import { CrudTable } from '../../components/admin/CrudTable'
import { EntityFormModal } from '../../components/admin/EntityFormModal'
import { ConfirmDialog, Input, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { regulationSchema } from '../../lib/academicSchemas'
import {
  createRegulation,
  deleteRegulation,
  listRegulations,
  updateRegulation,
  type Regulation,
} from '../../services/academic'

const PAGE_SIZE = 10

export default function Regulations() {
  const { selection, page, query, setLevel, setPage, setQuery } = useCatalogFilters()
  const departmentId = selection.department
  const list = useAsyncData(
    `regulations|${departmentId}|${page}|${query}`,
    () => listRegulations(departmentId, { page, pageSize: PAGE_SIZE, search: query }),
    { enabled: !!departmentId },
  )
  const [editing, setEditing] = useState<Regulation | 'new' | null>(null)
  const rows = list.data?.rows ?? list.previousData?.rows

  const del = useConfirmDelete<Regulation>({
    remove: (r) => deleteRegulation(r.id),
    title: (r) => `Delete regulation ${r.code}?`,
    message: () => 'This permanently deletes the regulation. Regulations that still have semesters cannot be deleted.',
    successMessage: (r) => `Deleted regulation ${r.code}`,
    onDeleted: () => (rows?.length === 1 && page > 1 ? setPage(page - 1) : list.reload()),
  })

  return (
    <>
      <CrudTable<Regulation>
        title="Regulations"
        description="Curriculum versions within a department, e.g. R2021."
        itemLabel="regulation"
        rowLabel={(r) => r.code}
        filters={<CatalogFilters depth={1} selection={selection} onChange={setLevel} />}
        blockedMessage={departmentId ? undefined : 'Select a department to manage its regulations.'}
        columns={[
          { key: 'code', header: 'Code', cell: (r) => <span className="font-mono text-sm font-medium">{r.code}</span> },
          { key: 'name', header: 'Name', cell: (r) => r.name || '—' },
          { key: 'year', header: 'Effective year', cell: (r) => r.effective_year ?? '—' },
        ]}
        rows={departmentId ? rows : undefined}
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
        emptyTitle="No regulations in this department"
        emptyDescription="Add a regulation such as R2021."
      />
      {editing && departmentId && (
        <RegulationForm
          key={editing === 'new' ? 'new' : editing.id}
          departmentId={departmentId}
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

function RegulationForm({
  departmentId,
  initial,
  onClose,
  onSaved,
}: {
  departmentId: string
  initial: Regulation | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const { submitting, errors, formError, submit } = useFormSubmit()
  const [values, setValues] = useState({
    code: initial?.code ?? '',
    name: initial?.name ?? '',
    effective_year: initial?.effective_year ? String(initial.effective_year) : '',
  })
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }))

  async function onSubmit() {
    const payload = { ...values, department_id: departmentId }
    const ok = await submit(regulationSchema, payload, async () => {
      if (initial) await updateRegulation(initial.id, payload)
      else await createRegulation(payload)
    })
    if (ok) {
      toast({ tone: 'success', title: initial ? 'Regulation updated' : 'Regulation created' })
      onSaved()
    }
  }

  return (
    <EntityFormModal
      open
      title={initial ? 'Edit regulation' : 'Add regulation'}
      submitLabel={initial ? 'Save changes' : 'Create regulation'}
      submitting={submitting}
      formError={formError}
      onClose={onClose}
      onSubmit={() => void onSubmit()}
    >
      <Input label="Code" value={values.code} onChange={set('code')} error={errors.code} maxLength={32} hint="e.g. R2021" autoComplete="off" required />
      <Input label="Name" optional value={values.name} onChange={set('name')} error={errors.name} maxLength={120} />
      <Input
        label="Effective year"
        optional
        type="number"
        inputMode="numeric"
        min={1990}
        max={2100}
        value={values.effective_year}
        onChange={set('effective_year')}
        error={errors.effective_year}
      />
    </EntityFormModal>
  )
}
