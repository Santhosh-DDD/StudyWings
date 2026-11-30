import { Sparkles } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { ErrorState } from '../../components/ErrorState'
import { Card, CardHeader, EmptyState, Skeleton } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import { getAiUsage, type AiUsage as Usage } from '../../services/admin'

const DAYS = 30
const dayFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
const numberFormat = new Intl.NumberFormat()

export default function AiUsage() {
  const usage = useAsyncData(`admin-ai-usage|${DAYS}`, () => getAiUsage(DAYS))
  const u = usage.data

  useEffect(() => {
    document.title = 'AI usage · StudyWings admin'
  }, [])

  const served = u ? u.totals.successes + u.totals.cache_hits : 0
  const hitRate = u && served > 0 ? Math.round((u.totals.cache_hits / served) * 100) : null

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-fg">AI usage</h1>
        <p className="mt-1 text-fg-muted">Practice-question generation over the last {DAYS} days (UTC).</p>
      </div>

      {usage.error ? (
        <ErrorState message={usage.error} onRetry={usage.reload} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="AI calls" value={u ? numberFormat.format(u.totals.calls) : undefined} hint="Requests sent to the model" />
            <Stat
              label="Cache hit rate"
              value={u ? (hitRate === null ? '—' : `${hitRate}%`) : undefined}
              hint={u ? `${numberFormat.format(u.totals.cache_hits)} of ${numberFormat.format(served)} served` : undefined}
            />
            <Stat label="Failed calls" value={u ? numberFormat.format(u.totals.failures) : undefined} hint="Invalid output or provider error" />
            <Stat label="Quota refusals" value={u ? numberFormat.format(u.totals.quota_refusals) : undefined} hint="Daily limit reached" />
          </div>
          {u && (
            <p className="text-sm text-fg-muted">
              Tokens: {numberFormat.format(u.totals.input_tokens)} input · {numberFormat.format(u.totals.output_tokens)} output
            </p>
          )}

          <Card>
            <CardHeader title="AI calls per day" description="Requests that reached the model. Cache hits are not counted." />
            {!u ? <Skeleton className="h-48" /> : <DailyChart daily={u.daily} />}
          </Card>

          <Card>
            <CardHeader title="Top users" description="By AI calls in this period." />
            {!u ? (
              <Skeleton className="h-32" />
            ) : u.top_users.length === 0 ? (
              <EmptyState icon={<Sparkles />} title="No AI usage yet" description="Usage appears here once students generate practice questions." />
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <table className="w-full min-w-[28rem] text-left text-sm">
                  <thead className="border-b border-border text-fg-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">User</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">AI calls</th>
                      <th scope="col" className="py-2 text-right font-medium">Cache hits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {u.top_users.map((t) => (
                      <tr key={t.user_id}>
                        <td className="py-2 pr-4">
                          <p className="font-medium text-fg">{t.full_name || 'Name not set'}</p>
                          <p className="text-fg-muted">{t.email ?? 'Deleted user'}</p>
                        </td>
                        <td className="py-2 pr-4 text-right text-fg tabular-nums">{numberFormat.format(t.calls)}</td>
                        <td className="py-2 text-right text-fg tabular-nums">{numberFormat.format(t.cache_hits)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card padding="sm">
      <p className="text-sm text-fg-muted">{label}</p>
      {value === undefined ? <Skeleton className="mt-1 h-7 w-14" /> : <p className="text-2xl font-semibold text-fg tabular-nums">{value}</p>}
      {hint && <p className="mt-0.5 text-xs text-fg-subtle">{hint}</p>}
    </Card>
  )
}

/** Single-series daily bar chart with per-bar hover/focus tooltip and a table view. */
function DailyChart({ daily }: { daily: Usage['daily'] }) {
  const [active, setActive] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const max = Math.max(1, ...daily.map((d) => d.calls))
  const total = daily.reduce((n, d) => n + d.calls, 0)
  const activeDay = active !== null ? daily[active] : null

  if (total === 0) {
    return <p className="py-8 text-center text-sm text-fg-muted">No AI calls in this period.</p>
  }

  return (
    <div className="space-y-3">
      <p className="min-h-5 text-sm text-fg" aria-live="polite">
        {activeDay ? (
          <>
            <span className="font-medium">{dayFormat.format(new Date(activeDay.date))}</span>: {activeDay.calls} call
            {activeDay.calls === 1 ? '' : 's'} · {activeDay.cache_hits} cache hit{activeDay.cache_hits === 1 ? '' : 's'} ·{' '}
            {activeDay.failures} failed
          </>
        ) : (
          <span className="text-fg-muted">Hover or focus a bar for details. Peak: {max} calls/day.</span>
        )}
      </p>
      <div className="flex h-40 items-end gap-0.5 border-b border-border" role="img" aria-label={`AI calls per day for ${daily.length} days, peak ${max}.`}>
        {daily.map((d, i) => (
          <button
            key={d.date}
            type="button"
            className="focus-ring group flex h-full min-w-0 flex-1 items-end rounded-t-sm"
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            aria-label={`${dayFormat.format(new Date(d.date))}: ${d.calls} calls`}
          >
            <span
              className={`block w-full rounded-t-[4px] ${active === i ? 'bg-primary-700' : 'bg-primary-500'}`}
              style={{ height: d.calls === 0 ? 0 : `${Math.max(3, (d.calls / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-fg-subtle">
        <span>{dayFormat.format(new Date(daily[0].date))}</span>
        <span>{dayFormat.format(new Date(daily[daily.length - 1].date))}</span>
      </div>
      <button
        type="button"
        className="focus-ring inline-flex min-h-11 items-center rounded text-sm font-medium text-primary-700 hover:underline"
        aria-expanded={showTable}
        onClick={() => setShowTable((v) => !v)}
      >
        {showTable ? 'Hide table' : 'Show as table'}
      </button>
      {showTable && (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-border bg-surface text-fg-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Date</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Calls</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Cache hits</th>
                <th scope="col" className="py-2 text-right font-medium">Failed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {daily.map((d) => (
                <tr key={d.date}>
                  <td className="py-1.5 pr-4 text-fg">{dayFormat.format(new Date(d.date))}</td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">{d.calls}</td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">{d.cache_hits}</td>
                  <td className="py-1.5 text-right tabular-nums">{d.failures}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
