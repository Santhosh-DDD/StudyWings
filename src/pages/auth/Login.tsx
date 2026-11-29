import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { homePathFor, useAuth } from '../../hooks/useAuth'
import { fieldErrors, loginSchema } from '../../lib/authSchemas'
import { AuthShell, Field, FormAlert, PasswordField, SubmitButton, textLink } from './AuthShell'

export default function Login() {
  const { session, role, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Redirect once signed in and the profile (role) is known.
  useEffect(() => {
    if (!loading && session) navigate(from ?? homePathFor(role), { replace: true })
  }, [loading, session, role, from, navigate])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setFormError(null)
    setSubmitting(true)
    const res = await signIn(parsed.data.email, parsed.data.password)
    setSubmitting(false)
    if (res.error) setFormError(res.error)
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Welcome back to StudyWings."
      footer={
        <>
          New to StudyWings?{' '}
          <Link to="/register" className={textLink}>
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <FormAlert tone="error">{formError}</FormAlert>}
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />
        <div className="flex justify-end">
          <Link to="/forgot-password" className={`${textLink} text-sm`}>
            Forgot password?
          </Link>
        </div>
        <SubmitButton loading={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</SubmitButton>
      </form>
    </AuthShell>
  )
}
