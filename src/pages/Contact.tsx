import { CheckCircle2, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { PublicPage } from '../components/PublicPage'
import { Button, Card, Input, Textarea } from '../components/ui'
import { useAuth } from '../hooks/useAuth'
import { useFormSubmit } from '../hooks/useFormSubmit'
import { contactSchema, sendContactMessage, type ContactValues } from '../services/publicSite'

export default function Contact() {
  const { user, profile } = useAuth()
  const { submitting, errors, formError, submit } = useFormSubmit()
  const [values, setValues] = useState<ContactValues>({
    name: profile?.full_name ?? '',
    email: user?.email ?? '',
    subject: '',
    message: '',
  })
  // Honeypot: hidden from people, often filled by bots. The server still rate-limits.
  const [website, setWebsite] = useState('')
  const [sent, setSent] = useState(false)

  const set = (k: keyof ContactValues) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (website) {
      setSent(true)
      return
    }
    const ok = await submit(contactSchema, values, () => sendContactMessage(values))
    if (ok) setSent(true)
  }

  return (
    <PublicPage title="Contact" heading="Contact us" description="Questions, corrections or partnership ideas — we read every message.">
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card padding="lg">
          {sent ? (
            <div role="status" className="flex flex-col items-center py-6 text-center">
              <CheckCircle2 className="size-12 text-success-600" aria-hidden="true" />
              <h2 className="mt-3 text-xl font-semibold text-fg">Message sent</h2>
              <p className="mt-1 max-w-md text-fg-muted">Thanks for getting in touch. An administrator will read your message.</p>
              <Button
                variant="secondary"
                className="mt-5"
                onClick={() => {
                  setValues((v) => ({ ...v, subject: '', message: '' }))
                  setSent(false)
                }}
              >
                Send another message
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
              {formError && (
                <p role="alert" className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-900">
                  {formError}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Name" value={values.name} onChange={set('name')} error={errors.name} maxLength={120} autoComplete="name" required />
                <Input label="Email" type="email" inputMode="email" value={values.email} onChange={set('email')} error={errors.email} maxLength={254} autoComplete="email" required />
              </div>
              <Input label="Subject" value={values.subject} onChange={set('subject')} error={errors.subject} maxLength={150} required />
              <Textarea label="Message" value={values.message} onChange={set('message')} error={errors.message} maxLength={5000} showCount rows={6} required />
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label htmlFor="contact-website">Website</label>
                <input id="contact-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </div>
              <div className="flex justify-end border-t border-border pt-4">
                <Button type="submit" loading={submitting} className="w-full sm:w-auto">
                  {submitting ? 'Sending…' : 'Send message'}
                </Button>
              </div>
            </form>
          )}
        </Card>
        <Card>
          <Mail className="size-6 text-primary-600" aria-hidden="true" />
          <h2 className="mt-2 font-semibold text-fg">Reporting a problem with a resource?</h2>
          <p className="mt-1 text-sm text-fg-muted">
            Include the subject code and resource title so we can find it quickly. Messages are limited to three per hour per
            email address to keep the inbox free of spam.
          </p>
        </Card>
      </div>
    </PublicPage>
  )
}
