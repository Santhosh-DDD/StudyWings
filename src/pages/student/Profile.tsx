import { LogOut } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import ContributorRequestNotice from '../../components/ContributorRequestNotice'
import { Badge, Button, Card, CardHeader, Input, Skeleton, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { useAuth } from '../../hooks/useAuth'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { resetPasswordSchema } from '../../lib/authSchemas'
import { getAccountDetails, profileNameSchema, updateMyName } from '../../services/student'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

export default function Profile() {
  const { user, profile, role, signOut } = useAuth()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const details = useAsyncData('profile-details', getAccountDetails)

  useEffect(() => {
    document.title = 'Profile · StudyWings'
  }, [])

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Profile</h1>
        <p className="mt-1 text-fg-muted">Manage your name, password and contributor access.</p>
      </div>

      <Card>
        <CardHeader title="Account" />
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
          <dt className="font-medium text-fg-subtle">Email</dt>
          <dd className="break-all text-fg">{user?.email}</dd>
          <dt className="font-medium text-fg-subtle">Role</dt>
          <dd>
            <Badge tone={role === 'admin' ? 'danger' : role === 'contributor' ? 'success' : 'primary'} className="capitalize">
              {role}
            </Badge>
          </dd>
          <dt className="font-medium text-fg-subtle">Member since</dt>
          <dd className="text-fg">
            {details.data ? (
              dateFormat.format(new Date(details.data.memberSince))
            ) : details.error ? (
              <span className="text-fg-muted">Unavailable</span>
            ) : (
              <Skeleton className="h-5 w-32" />
            )}
          </dd>
        </dl>
      </Card>

      {profile && <NameForm key={profile.full_name ?? ''} initialName={profile.full_name ?? ''} />}
      <PasswordForm />

      {role !== 'admin' && (
        <Card>
          <CardHeader title="Contributor access" description="Approved contributors can upload notes, PYQs and syllabus PDFs for admin review." />
          <ContributorRequestNotice />
        </Card>
      )}

      <Card>
        <CardHeader title="Sign out" description="Sign out of StudyWings on this device." />
        <Button variant="secondary" onClick={() => void handleSignOut()} loading={signingOut} className="w-full sm:w-auto">
          <LogOut className="size-4" aria-hidden="true" />
          Sign out
        </Button>
      </Card>
    </div>
  )
}

function NameForm({ initialName }: { initialName: string }) {
  const { refreshProfile } = useAuth()
  const { toast } = useToast()
  const [fullName, setFullName] = useState(initialName)
  const { submitting, errors, formError, submit } = useFormSubmit()
  const unchanged = fullName.trim() === initialName.trim()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const ok = await submit(profileNameSchema, { fullName }, async () => {
      await updateMyName(fullName)
      await refreshProfile()
    })
    if (ok) toast({ tone: 'success', title: 'Name updated' })
  }

  return (
    <Card>
      <CardHeader title="Your name" />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          label="Full name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          maxLength={120}
          error={errors.fullName ?? formError ?? undefined}
          required
        />
        <Button type="submit" loading={submitting} disabled={unchanged} className="w-full sm:w-auto">
          {submitting ? 'Saving…' : 'Save name'}
        </Button>
      </form>
    </Card>
  )
}

function PasswordForm() {
  const { updatePassword } = useAuth()
  const { toast } = useToast()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const { submitting, errors, formError, submit } = useFormSubmit()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const ok = await submit(resetPasswordSchema, { password, confirmPassword }, async () => {
      const res = await updatePassword(password)
      if (res.error) throw new Error(res.error)
    })
    if (ok) {
      setPassword('')
      setConfirmPassword('')
      toast({ tone: 'success', title: 'Password changed' })
    }
  }

  return (
    <Card>
      <CardHeader title="Change password" />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && (
          <p role="alert" className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-900">
            {formError}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="At least 8 characters, including a letter and a number."
            error={errors.password}
            required
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            required
          />
        </div>
        <Button type="submit" loading={submitting} disabled={!password} className="w-full sm:w-auto">
          {submitting ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </Card>
  )
}
