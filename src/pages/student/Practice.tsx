import { Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { CatalogFilters } from '../../components/CatalogFilters'
import { ErrorState } from '../../components/ErrorState'
import { PracticeGenerator } from '../../components/practice/PracticeGenerator'
import { Card, CardHeader, EmptyState } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useCatalogFilters } from '../../hooks/useCatalogFilters'
import { listSyllabus } from '../../services/browse'

/** AI practice: choose department > regulation > semester > subject > unit, then generate. */
export default function Practice() {
  const { selection, setLevel } = useCatalogFilters()

  useEffect(() => {
    document.title = 'AI practice · StudyWings'
  }, [])

  // Topics for the chosen subject's units (to label the unit and block units without topics).
  const syllabus = useAsyncData(`practice-syllabus|${selection.subject}`, () => listSyllabus(selection.subject), {
    enabled: !!selection.subject,
  })
  const unit = syllabus.data?.find((u) => u.id === selection.unit)
  const unitLabel = unit ? `Unit ${unit.unit_number}: ${unit.title}` : undefined
  const blockedReason =
    unit && unit.topics.length === 0
      ? 'This unit has no syllabus topics yet, so questions cannot be generated for it. Choose another unit.'
      : undefined

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">AI practice</h1>
        <p className="mt-1 text-fg-muted">
          Generate exam-style questions with model answers from a unit's syllabus topics.
        </p>
      </div>

      <Card>
        <CardHeader title="Choose a unit" description="Questions are written only from the topics listed for that unit." />
        <CatalogFilters depth={5} selection={selection} onChange={setLevel} />
      </Card>

      {syllabus.error && <ErrorState message={syllabus.error} onRetry={syllabus.reload} />}

      {selection.unit ? (
        <Card>
          <CardHeader title={unitLabel ?? 'Generate questions'} description={unit ? `${unit.topics.length} syllabus topic${unit.topics.length === 1 ? '' : 's'}` : undefined} />
          <PracticeGenerator unitId={selection.unit} unitLabel={unitLabel} blockedReason={blockedReason} />
        </Card>
      ) : (
        <EmptyState
          icon={<Sparkles />}
          title="Pick a unit to start"
          description="Select your department, regulation, semester, subject and unit above."
        />
      )}
    </div>
  )
}
