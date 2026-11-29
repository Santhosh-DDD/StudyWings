import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { BrandLogo } from '../../components/BrandLogo'
import { Button, Card, Input, type InputProps } from '../../components/ui'

// Auth-page helpers built on the shared src/components/ui design system.

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    document.title = `${title} · StudyWings`
  }, [title])

  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted">
      <header className="px-4 py-3 sm:px-6">
        <BrandLogo />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-12 sm:items-center">
        <div className="w-full max-w-md">
          <Card padding="lg" className="rounded-panel">
            <h1 className="text-2xl font-semibold text-fg">{title}</h1>
            {subtitle && <p className="mt-1 text-fg-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </Card>
          {footer && <div className="mt-4 text-center text-sm text-fg-muted">{footer}</div>}
        </div>
      </main>
    </div>
  )
}

type FieldProps = InputProps & { id: string }

export function Field(props: FieldProps) {
  return <Input {...props} />
}

export function PasswordField(props: Omit<FieldProps, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      endAdornment={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="focus-ring inline-flex size-11 items-center justify-center rounded-control text-fg-subtle hover:text-fg"
        >
          {visible ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      }
    />
  )
}

export function SubmitButton({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <Button type="submit" loading={loading} fullWidth>
      {children}
    </Button>
  )
}

export function FormAlert({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  const isError = tone === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex gap-2 rounded-control border p-3 text-sm ${isError ? 'border-danger-200 bg-danger-50 text-danger-900' : 'border-success-200 bg-success-50 text-success-900'}`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      <div className="space-y-1">{children}</div>
    </div>
  )
}

export const textLink =
  'focus-ring inline-block rounded py-3 font-medium text-primary-700 underline-offset-2 hover:underline'
