import { useAsyncData } from '../hooks/useAsyncData'
import { CATALOG_LEVELS, type CatalogLevel, type CatalogSelection } from '../hooks/useCatalogFilters'
import {
  departmentOptions,
  regulationOptions,
  semesterOptions,
  subjectOptions,
  unitOptions,
} from '../services/academic'
import { Select, type SelectOption } from './ui'

interface CatalogFiltersProps {
  /** How many levels to show: 1 = department … 5 = department > unit. */
  depth: 1 | 2 | 3 | 4 | 5
  /** Label for the empty option once a level is available (e.g. "All semesters"). */
  allLabel?: (level: CatalogLevel) => string
  selection: CatalogSelection
  onChange: (level: CatalogLevel, value: string) => void
  /** Per-level validation messages (forms). */
  errors?: Partial<Record<CatalogLevel, string>>
  /** Overrides the default responsive grid classes. */
  gridClassName?: string
}

const LABELS: Record<CatalogLevel, string> = {
  department: 'Department',
  regulation: 'Regulation',
  semester: 'Semester',
  subject: 'Subject',
  unit: 'Unit',
}

/** Cascading parent selectors: department > regulation > semester > subject. */
export function CatalogFilters({ depth, selection, onChange, allLabel, errors, gridClassName }: CatalogFiltersProps) {
  const departments = useAsyncData('opt-departments', async () =>
    (await departmentOptions()).map((d) => ({ value: d.id, label: `${d.name} (${d.code})` })),
  )
  const regulations = useAsyncData(
    `opt-regulations-${selection.department}`,
    async () =>
      (await regulationOptions(selection.department)).map((r) => ({
        value: r.id,
        label: r.name ? `${r.code} — ${r.name}` : r.code,
      })),
    { enabled: depth >= 2 && !!selection.department },
  )
  const semesters = useAsyncData(
    `opt-semesters-${selection.regulation}`,
    async () =>
      (await semesterOptions(selection.regulation)).map((s) => ({ value: s.id, label: `Semester ${s.number}` })),
    { enabled: depth >= 3 && !!selection.regulation },
  )
  const subjects = useAsyncData(
    `opt-subjects-${selection.semester}`,
    async () =>
      (await subjectOptions(selection.semester)).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })),
    { enabled: depth >= 4 && !!selection.semester },
  )

  const units = useAsyncData(
    `opt-units-${selection.subject}`,
    async () =>
      (await unitOptions(selection.subject)).map((u) => ({ value: u.id, label: `Unit ${u.unit_number} — ${u.title}` })),
    { enabled: depth >= 5 && !!selection.subject },
  )

  const sources = { department: departments, regulation: regulations, semester: semesters, subject: subjects, unit: units }

  return (
    <div className={gridClassName ?? (depth >= 5 ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4')}>
      {CATALOG_LEVELS.slice(0, depth).map((level, i) => {
        const parent = i === 0 ? 'root' : selection[CATALOG_LEVELS[i - 1]]
        const src = sources[level]
        const options: SelectOption[] = src.data ?? []
        const waitingForParent = !parent
        const placeholder = waitingForParent
          ? `Select ${LABELS[CATALOG_LEVELS[i - 1]].toLowerCase()} first`
          : src.loading
            ? 'Loading…'
            : options.length === 0
              ? `No ${LABELS[level].toLowerCase()}s yet`
              : allLabel
                ? allLabel(level)
                : `Select ${LABELS[level].toLowerCase()}`
        return (
          <Select
            key={level}
            label={LABELS[level]}
            value={selection[level]}
            onChange={(e) => onChange(level, e.target.value)}
            placeholder={placeholder}
            options={options}
            disabled={waitingForParent || src.loading || options.length === 0}
            error={errors?.[level] ?? src.error ?? undefined}
          />
        )
      })}
    </div>
  )
}
