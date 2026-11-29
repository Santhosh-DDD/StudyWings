import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import PageLoader from '../../components/PageLoader'
import { homePathFor, useAuth } from '../../hooks/useAuth'
import { fieldErrors, resetPasswordSchema } from '../../lib/authSchemas'
import { AuthShell, FormAlert, PasswordField, SubmitButton, textLink } from './AuthShell'

/**
 * Landing page for the password-recovery email link. The Supabase client
 * exchanges the code in the URL for a recovery session automatically.
 */
export default function ResetPassword() {
  const { session, role, loading, updatePassword } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [updated, setUpdated] = useState(false)

  if (loading) return <PageLoader label="Verifying your reset link…" />

  if (!session) {
    return (
      <AuthShell title="Reset link invalid or expired">
        <div className="space-y-4">
          <FormAlert tone="error">
            <p>
              This password reset link is invalid, has expired, or was opened in a different browser. Request a new
              link and open it in this browser.
            </p>
          </FormAlert>
          <Link to="/forgot-password" className={textLink}>
            Request a new reset link
          </Link>
        </div>
      </AuthShell>
    )
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword })
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      return
    }
    setErrors({})
    setFormError(null)
    setSubmitting(true)
    const res = await updatePassword(parsed.data.password)
    setSubmitting(false)
    if (res.error) setFormError(res.error)
    else setUpdated(true)
  }

  if (updated) {
    return (
      <AuthShell title="Password updated">
        <div className="space-y-4">
          <FormAlert tone="success">
            <p>Your password has been changed. You are signed in.</p>
          </FormAlert>
          <Link
            to={homePathFor(role)}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Continue to StudyWings
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <FormAlert tone="error">{formError}</FormAlert>}
        <PasswordField
          id="password"
          label="New password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint="At least 8 characters, including a letter and a number."
          required
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          required
        />
        <SubmitButton loading={submitting}>{submitting ? 'Updating…' : 'Update password'}</SubmitButton>
      </form>
    </AuthShell>
  )
}
