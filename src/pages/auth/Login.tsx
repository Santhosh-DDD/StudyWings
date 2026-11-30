import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { homePathFor, useAuth } from '../../hooks/useAuth'
import { fieldErrors, loginSchema } from '../../lib/authSchemas'
import { AuthShell, Field, FormAlert, PasswordField, SubmitButton, textLink } from './AuthShell'

export default function Login() {
  const { session, role, loading, signIn, resendConfirmation } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  /** Email whose sign-in failed because it is unconfirmed (offers a resend). */
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [resendError, setResendError] = useState<string | null>(null)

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
    setResendState('idle')
    setResendError(null)
    setSubmitting(true)
    const res = await signIn(parsed.data.email, parsed.data.password)
    setSubmitting(false)
    setUnconfirmedEmail(res.emailNotConfirmed ? parsed.data.email : null)
    if (res.error) setFormError(res.error)
  }

  async function handleResend() {
    if (!unconfirmedEmail || resendState === 'sending') return
    setResendState('sending')
    setResendError(null)
    const res = await resendConfirmation(unconfirmedEmail)
    if (res.error) {
      setResendState('idle')
      setResendError(res.error)
    } else {
      setResendState('sent')
    }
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
        {formError && resendState !== 'sent' && (
          <FormAlert tone="error">
            <p>{formError}</p>
            {unconfirmedEmail && (
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={resendState === 'sending'}
                className="focus-ring min-h-11 rounded font-medium text-danger-900 underline underline-offset-2 disabled:opacity-60"
              >
                {resendState === 'sending' ? 'Sending…' : 'Resend confirmation email'}
              </button>
            )}
            {resendError && <p>{resendError}</p>}
          </FormAlert>
        )}
        {resendState === 'sent' && unconfirmedEmail && (
          <FormAlert tone="success">
            <p>
              We sent a new confirmation link to <span className="break-all font-medium">{unconfirmedEmail}</span>. Open
              it, then sign in. Check your spam folder if it doesn't arrive within a few minutes.
            </p>
          </FormAlert>
        )}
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
