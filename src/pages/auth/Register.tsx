import { BookOpen, Upload } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { homePathFor, useAuth } from '../../hooks/useAuth'
import { fieldErrors, registerSchema } from '../../lib/authSchemas'
import { AuthShell, Field, FormAlert, PasswordField, SubmitButton, textLink } from './AuthShell'

type AccountType = 'student' | 'contributor'

export default function Register() {
  const { session, role, loading, signUp } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [accountType, setAccountType] = useState<AccountType>('student')
  const [contributorMessage, setContributorMessage] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<{ email: string; contributor: boolean } | null>(null)

  // If email confirmation is disabled, sign-up creates a session immediately.
  useEffect(() => {
    if (!loading && session && !done) navigate(homePathFor(role), { replace: true })
  }, [loading, session, role, done, navigate])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      accountType,
      contributorMessage,
    })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setFormError(null)
    setSubmitting(true)
    const d = parsed.data
    const res = await signUp({
      email: d.email,
      password: d.password,
      fullName: d.fullName,
      wantsContributor: d.accountType === 'contributor',
      contributorMessage: d.contributorMessage,
    })
    setSubmitting(false)
    if (res.error) {
      setFormError(res.error)
      return
    }
    if (res.needsEmailConfirmation) setDone({ email: d.email, contributor: d.accountType === 'contributor' })
  }

  if (done) {
    return (
      <AuthShell title="Check your email">
        <div className="space-y-4">
          <FormAlert tone="success">
            <p>
              If <span className="font-medium break-all">{done.email}</span> can be registered, we have sent a
              confirmation link to it. Open the link to activate your account, then sign in.
            </p>
          </FormAlert>
          {done.contributor && (
            <p className="text-sm text-slate-600">
              Your contributor request will be <span className="font-medium">pending review</span> by an administrator.
              You will have student access until it is approved, and you can check its status on your dashboard.
            </p>
          )}
          <Link
            to="/login"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Go to sign in
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join StudyWings to access notes, PYQs and syllabus."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className={textLink}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <FormAlert tone="error">{formError}</FormAlert>}

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">I want to</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <AccountOption
              value="student"
              current={accountType}
              onChange={setAccountType}
              icon={<BookOpen className="size-5" aria-hidden="true" />}
              title="Study"
              description="Browse and download resources."
            />
            <AccountOption
              value="contributor"
              current={accountType}
              onChange={setAccountType}
              icon={<Upload className="size-5" aria-hidden="true" />}
              title="Study and contribute"
              description="Also request to upload resources."
            />
          </div>
        </fieldset>

        <Field
          id="fullName"
          label="Full name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.fullName}
          maxLength={120}
          required
        />
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <PasswordField
          id="password"
          label="Password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="At least 8 characters, including a letter and a number."
          required
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          required
        />

        {accountType === 'contributor' && (
          <div className="space-y-1">
            <label htmlFor="contributorMessage" className="block text-sm font-medium text-slate-800">
              Why would you like to contribute? <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="contributorMessage"
              rows={3}
              maxLength={1000}
              value={contributorMessage}
              onChange={(e) => setContributorMessage(e.target.value)}
              aria-invalid={errors.contributorMessage ? true : undefined}
              aria-describedby="contributorMessage-hint"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-indigo-500 focus:outline-2 focus:outline-indigo-200"
            />
            <p id="contributorMessage-hint" className={`text-sm ${errors.contributorMessage ? 'text-red-700' : 'text-slate-500'}`}>
              {errors.contributorMessage ??
                'You start with a student account. An administrator reviews your request before upload access is granted.'}
            </p>
          </div>
        )}

        <SubmitButton loading={submitting}>{submitting ? 'Creating account…' : 'Create account'}</SubmitButton>
      </form>
    </AuthShell>
  )
}

function AccountOption({
  value,
  current,
  onChange,
  icon,
  title,
  description,
}: {
  value: AccountType
  current: AccountType
  onChange: (v: AccountType) => void
  icon: ReactNode
  title: string
  description: string
}) {
  const checked = value === current
  return (
    <label
      className={`flex min-h-11 cursor-pointer gap-3 rounded-lg border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-indigo-600 ${checked ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:bg-slate-50'}`}
    >
      <input
        type="radio"
        name="accountType"
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      <span className={checked ? 'text-indigo-700' : 'text-slate-500'}>{icon}</span>
      <span>
        <span className="block font-medium text-slate-900">{title}</span>
        <span className="block text-sm text-slate-600">{description}</span>
      </span>
    </label>
  )
}
