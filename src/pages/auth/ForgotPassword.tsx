import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { fieldErrors, forgotPasswordSchema } from '../../lib/authSchemas'
import { AuthShell, Field, FormAlert, SubmitButton, textLink } from './AuthShell'

export default function ForgotPassword() {
  const { resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const parsed = forgotPasswordSchema.safeParse({ email })
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).email)
      return
    }
    setError(undefined)
    setFormError(null)
    setSubmitting(true)
    const res = await resetPassword(parsed.data.email)
    setSubmitting(false)
    if (res.error) setFormError(res.error)
    else setSentTo(parsed.data.email)
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={
        <Link to="/login" className={textLink}>
          Back to sign in
        </Link>
      }
    >
      {sentTo ? (
        <FormAlert tone="success">
          <p>
            If an account exists for <span className="font-medium break-all">{sentTo}</span>, a reset link is on its
            way. Open it in this browser to set a new password.
          </p>
        </FormAlert>
      ) : (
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
            error={error}
            required
          />
          <SubmitButton loading={submitting}>{submitting ? 'Sending…' : 'Send reset link'}</SubmitButton>
        </form>
      )}
    </AuthShell>
  )
}
