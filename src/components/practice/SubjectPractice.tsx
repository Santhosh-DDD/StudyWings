import { LogIn, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import type { SyllabusUnit } from '../../services/browse'
import { buttonClasses, EmptyState, Select, Skeleton } from '../ui'
import { PracticeGenerator } from './PracticeGenerator'

/** Practice tab on the subject page: pick one of the subject's units and generate. */
export function SubjectPractice({ units }: { units: SyllabusUnit[] | undefined }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  const withTopics = units?.filter((u) => u.topics.length > 0) ?? []
  const [chosen, setChosen] = useState('')
  const unitId = withTopics.find((u) => u.id === chosen)?.id ?? withTopics[0]?.id ?? ''
  const unit = withTopics.find((u) => u.id === unitId)

  if (loading || !units) {
    return (
      <div className="space-y-3">
        <span className="sr-only" role="status">
          Loading practice…
        </span>
        <Skeleton className="h-12" />
        <Skeleton className="h-24" />
      </div>
    )
  }

  if (!session) {
    return (
      <EmptyState
        icon={<LogIn />}
        title="Sign in to practise with AI"
        description="Generate exam-style questions with model answers from this subject's syllabus topics."
        action={
          <Link
            to="/login"
            state={{ from: location.pathname + location.search }}
            className={buttonClasses('primary')}
          >
            Sign in
          </Link>
        }
      />
    )
  }

  if (withTopics.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles />}
        title="Practice isn't available yet"
        description="Questions are generated from unit topics, and no units in this subject have topics yet."
      />
    )
  }

  return (
    <div className="space-y-5">
      <Select
        label="Unit"
        value={unitId}
        onChange={(e) => setChosen(e.target.value)}
        options={withTopics.map((u) => ({ value: u.id, label: `Unit ${u.unit_number}: ${u.title}` }))}
        hint={units.length > withTopics.length ? 'Units without syllabus topics are not listed.' : undefined}
        containerClassName="max-w-xl"
      />
      <PracticeGenerator unitId={unitId} unitLabel={unit ? `Unit ${unit.unit_number}: ${unit.title}` : undefined} />
    </div>
  )
}
