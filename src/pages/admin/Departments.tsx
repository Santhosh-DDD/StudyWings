import { useState } from 'react'
import { CrudTable } from '../../components/admin/CrudTable'
import { EntityFormModal } from '../../components/admin/EntityFormModal'
import { ConfirmDialog, Input, Textarea, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { useConfirmDelete } from '../../hooks/useConfirmDelete'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { departmentSchema } from '../../lib/academicSchemas'
import {
  createDepartment,
  deleteDepartment,
  listDepartments,
  updateDepartment,
  type Department,
} from '../../services/academic'

const PAGE_SIZE = 10

export default function Departments() {
  const { page, query, setPage, setQuery } = useCatalogFilters()
  const list = useAsyncData(`departments|${page}|${query}`, () =>
    listDepartments({ page, pageSize: PAGE_SIZE, search: query }),
  )
  const [editing, setEditing] = useState<Department | 'new' | null>(null)
  const rows = list.data?.rows ?? list.previousData?.rows

  const del = useConfirmDelete<Department>({
    remove: (d) => deleteDepartment(d.id),
    title: (d) => `Delete ${d.name}?`,
    message: () =>
      'This permanently deletes the department. Departments that still have regulations cannot be deleted.',
    successMessage: (d) => `Deleted ${d.name}`,
    onDeleted: () => (rows?.length === 1 && page > 1 ? setPage(page - 1) : list.reload()),
  })

  return (
    <>
      <CrudTable<Department>
        title="Departments"
        description="Top level of the academic catalog."
        itemLabel="department"
        rowLabel={(d) => d.name}
        columns={[
          { key: 'code', header: 'Code', cell: (d) => <span className="font-mono text-sm">{d.code}</span> },
          { key: 'name', header: 'Name', cell: (d) => <span className="font-medium">{d.name}</span> },
          {
            key: 'description',
            header: 'Description',
            cell: (d) => <span className="line-clamp-2 text-fg-muted">{d.description || '—'}</span>,
          },
        ]}
        rows={rows}
        total={list.data?.total ?? list.previousData?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        search={{ value: query, onChange: setQuery, placeholder: 'Search by name or code' }}
        onCreate={() => setEditing('new')}
        onEdit={setEditing}
        onDelete={del.request}
        emptyTitle="No departments yet"
        emptyDescription="Add the first department to start building the catalog."
      />
      {editing && (
        <DepartmentForm
          key={editing === 'new' ? 'new' : editing.id}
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

function DepartmentForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: Department | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const { submitting, errors, formError, submit } = useFormSubmit()
  const [values, setValues] = useState({
    code: initial?.code ?? '',
    name: initial?.name ?? '',
    description: initial?.description ?? '',
  })
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }))

  async function onSubmit() {
    const ok = await submit(departmentSchema, values, async () => {
      if (initial) await updateDepartment(initial.id, values)
      else await createDepartment(values)
    })
    if (ok) {
      toast({ tone: 'success', title: initial ? 'Department updated' : 'Department created' })
      onSaved()
    }
  }

  return (
    <EntityFormModal
      open
      title={initial ? 'Edit department' : 'Add department'}
      submitLabel={initial ? 'Save changes' : 'Create department'}
      submitting={submitting}
      formError={formError}
      onClose={onClose}
      onSubmit={() => void onSubmit()}
    >
      <Input label="Code" value={values.code} onChange={set('code')} error={errors.code} maxLength={16} hint="e.g. CSE" autoComplete="off" required />
      <Input label="Name" value={values.name} onChange={set('name')} error={errors.name} maxLength={120} hint="e.g. Computer Science and Engineering" required />
      <Textarea label="Description" optional value={values.description} onChange={set('description')} error={errors.description} maxLength={2000} showCount rows={3} />
    </EntityFormModal>
  )
}
