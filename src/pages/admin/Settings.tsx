import { Settings as SettingsIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { ErrorState } from '../../components/ErrorState'
import { Button, Card, CardHeader, EmptyState, Input, Skeleton, useToast } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import {
  listSettings,
  NUMERIC_SETTINGS,
  settingSchema,
  updateNumericSetting,
  type NumericSettingKey,
  type PlatformSetting,
} from '../../services/admin'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const HELP: Record<NumericSettingKey, string> = {
  ai_daily_limit:
    'How many new AI generations each user may run per day (UTC). Reusing saved questions does not count. 0 turns generation off.',
  max_upload_mb:
    'Largest PDF contributors can submit. Enforced by the database for new uploads; 20 MB is the storage ceiling.',
}

function isNumericKey(key: string): key is NumericSettingKey {
  return key in NUMERIC_SETTINGS
}

export default function AdminSettings() {
  const settings = useAsyncData('admin-settings', listSettings)

  useEffect(() => {
    document.title = 'Settings · StudyWings admin'
  }, [])

  const editable = settings.data?.filter((s) => isNumericKey(s.key)) ?? []

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Platform settings</h1>
        <p className="mt-1 text-fg-muted">Changes apply immediately and are recorded in the audit log.</p>
      </div>
      {settings.error ? (
        <ErrorState message={settings.error} onRetry={settings.reload} />
      ) : !settings.data ? (
        <div className="space-y-3">
          <span className="sr-only" role="status">
            Loading settings…
          </span>
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : editable.length === 0 ? (
        <EmptyState icon={<SettingsIcon />} title="No editable settings" description="The settings table has no known keys." />
      ) : (
        editable.map((s) => <SettingForm key={`${s.key}|${s.updatedAt}`} setting={s} onSaved={settings.reload} />)
      )}
    </div>
  )
}

function SettingForm({ setting, onSaved }: { setting: PlatformSetting; onSaved: () => void }) {
  const key = setting.key as NumericSettingKey
  const meta = NUMERIC_SETTINGS[key]
  const { toast } = useToast()
  const initial = typeof setting.value === 'number' ? String(setting.value) : ''
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const parsed = settingSchema(key).safeParse({ value: value.trim() === '' ? Number.NaN : value })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid number.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await updateNumericSetting(key, parsed.data.value)
      toast({ tone: 'success', title: 'Setting saved', description: `${meta.label}: ${parsed.data.value} ${meta.unit}` })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the setting.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader title={meta.label} description={HELP[key]} />
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Input
          label={`Value (${meta.unit})`}
          type="number"
          inputMode="numeric"
          min={meta.min}
          max={meta.max}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          hint={`${meta.min}–${meta.max}`}
          error={error ?? undefined}
          containerClassName="sm:w-48"
          required
        />
        <Button type="submit" loading={saving} disabled={value === initial} className="sm:mt-7">
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </form>
      <p className="mt-3 text-xs text-fg-subtle">Last changed {dateFormat.format(new Date(setting.updatedAt))}</p>
    </Card>
  )
}
