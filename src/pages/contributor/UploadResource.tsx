import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { SubmissionForm } from '../../components/contributor/SubmissionForm'
import { Card, useToast } from '../../components/ui'
import { createSubmission } from '../../services/submissions'

export default function UploadResource() {
  const navigate = useNavigate()
  const { toast } = useToast()
  useEffect(() => {
    document.title = 'Upload resource · StudyWings'
  }, [])

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Upload resource</h1>
        <p className="mt-1 text-fg-muted">
          Your PDF stays private until an admin approves it. You can edit it while it is pending.
        </p>
      </div>
      <Card>
        <SubmissionForm
          submitLabel="Submit for review"
          onCancel={() => navigate('/contributor')}
          onSubmit={async (values, file, onProgress) => {
            if (!file) return
            const { id } = await createSubmission(values, file, onProgress)
            toast({ tone: 'success', title: 'Submitted for review', description: 'An admin will review your upload.' })
            navigate(`/contributor/submissions/${id}`, { replace: true })
          }}
        />
      </Card>
    </div>
  )
}
