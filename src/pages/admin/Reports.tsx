import { CheckCircle2, Eye, RotateCcw, XCircle } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CrudTable } from '../../components/admin/CrudTable'
import { ReportTargetSummary } from '../../components/ReportTargetSummary'
import { Badge, Button, Modal, Select, Textarea, useToast, type BadgeTone } from '../../components/ui'
import { useAsyncData } from '../../hooks/useAsyncData'
import {
  isReportReason,
  isReportStatus,
  isReportTarget,
  listAdminReports,
  reopenReport,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_LABELS,
  resolutionSchema,
  resolveReport,
  type AdminReportRow,
  type ReportReason,
  type ReportStatus,
  type ReportTarget,
} from '../../services/reports'

const PAGE_SIZE = 10
const statusTone: Record<ReportStatus, BadgeTone> = { open: 'warning', resolved: 'success', dismissed: 'neutral' }
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export default function Reports() {
  const [params, setParams] = useSearchParams()
  // Default view is the open queue; "all" shows every status.
  const rawStatus = params.get('status')
  const status: ReportStatus | undefined = rawStatus === 'all' ? undefined : isReportStatus(rawStatus) ? rawStatus : 'open'
  const rawTarget = params.get('target')
  const target: ReportTarget | undefined = isReportTarget(rawTarget) ? rawTarget : undefined
  const rawReason = params.get('reason')
  const reason: ReportReason | undefined = isReportReason(rawReason) ? rawReason : undefined
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1)

  const [selected, setSelected] = useState<AdminReportRow | null>(null)

  const list = useAsyncData(`admin-reports|${status ?? 'all'}|${target ?? ''}|${reason ?? ''}|${page}`, () =>
    listAdminReports({ status, target, reason }, page, PAGE_SIZE),
  )
  const rows = list.data?.rows ?? list.previousData?.rows

  useEffect(() => {
    document.title = 'Reports · StudyWings admin'
  }, [])

  function update(changes: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  function setPage(p: number) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (p > 1) next.set('page', String(p))
        else next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  const filters = (
    <div className="grid gap-3 sm:grid-cols-3">
      <Select
        label="Status"
        value={rawStatus === 'all' ? 'all' : (status ?? 'open')}
        onChange={(e) => update({ status: e.target.value === 'open' ? null : e.target.value })}
        options={[
          { value: 'open', label: 'Open' },
          { value: 'resolved', label: 'Resolved' },
          { value: 'dismissed', label: 'Dismissed' },
          { value: 'all', label: 'All statuses' },
        ]}
      />
      <Select
        label="Content type"
        value={target ?? ''}
        onChange={(e) => update({ target: e.target.value || null })}
        placeholder="All types"
        options={(Object.keys(REPORT_TARGET_LABELS) as ReportTarget[]).map((t) => ({ value: t, label: REPORT_TARGET_LABELS[t] }))}
      />
      <Select
        label="Reason"
        value={reason ?? ''}
        onChange={(e) => update({ reason: e.target.value || null })}
        placeholder="All reasons"
        options={(Object.keys(REPORT_REASON_LABELS) as ReportReason[]).map((r) => ({ value: r, label: REPORT_REASON_LABELS[r] }))}
      />
    </div>
  )

  return (
    <>
      <CrudTable<AdminReportRow>
        title="Content reports"
        description="Problems reported by students. Resolve or dismiss each one with a note the reporter can read."
        itemLabel="report"
        rowLabel={(r) => `${REPORT_REASON_LABELS[r.reason]} report`}
        columns={[
          {
            key: 'target',
            header: 'Reported content',
            cell: (r) => <ReportTargetSummary report={r} />,
          },
          {
            key: 'reason',
            header: 'Reason',
            cell: (r) => <Badge tone="neutral">{REPORT_REASON_LABELS[r.reason]}</Badge>,
          },
          {
            key: 'status',
            header: 'Status',
            cell: (r) => <Badge tone={statusTone[r.status]}>{REPORT_STATUS_LABELS[r.status]}</Badge>,
          },
          {
            key: 'reported',
            header: 'Reported',
            cell: (r) => (
              <div className="text-sm">
                <p>{dateFormat.format(new Date(r.created_at))}</p>
                <p className="text-xs text-fg-subtle">{r.reporter?.full_name || 'Unnamed user'}</p>
              </div>
            ),
          },
        ]}
        rows={rows}
        total={list.data?.total ?? list.previousData?.total ?? 0}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        filters={filters}
        rowActions={(r) => (
          <Button
            variant="secondary"
            onClick={() => setSelected(r)}
            aria-label={`Review ${REPORT_REASON_LABELS[r.reason].toLowerCase()} report from ${dateFormat.format(new Date(r.created_at))}`}
            leftIcon={<Eye className="size-4" aria-hidden="true" />}
          >
            Review
          </Button>
        )}
        emptyTitle={status === 'open' ? 'No open reports' : 'No reports match these filters'}
        emptyDescription={status === 'open' ? 'New reports from students will appear here.' : 'Try a different status, type or reason.'}
      />
      {selected && (
        <ReviewModal
          key={selected.id}
          report={selected}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null)
            if (rows?.length === 1 && page > 1) setPage(page - 1)
            else list.reload()
          }}
        />
      )}
    </>
  )
}

function ReviewModal({ report: r, onClose, onChanged }: { report: AdminReportRow; onClose: () => void; onChanged: () => void }) {
  const { toast } = useToast()
  const formId = useId()
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'resolved' | 'dismissed' | 'reopen' | null>(null)
  const isOpen = r.status === 'open'

  async function submit(action: 'resolved' | 'dismissed') {
    if (busy) return
    const parsed = resolutionSchema.safeParse({ status: action, note })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the note.')
      return
    }
    setBusy(action)
    setError(null)
    try {
      await resolveReport(r.id, parsed.data)
      toast({ tone: 'success', title: action === 'resolved' ? 'Report resolved' : 'Report dismissed' })
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the report.')
    } finally {
      setBusy(null)
    }
  }

  async function handleReopen() {
    if (busy) return
    setBusy('reopen')
    setError(null)
    try {
      await reopenReport(r.id)
      toast({ tone: 'success', title: 'Report reopened' })
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reopen the report.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      dismissible={!busy}
      size="lg"
      title="Review report"
      description={`${REPORT_REASON_LABELS[r.reason]} · reported ${dateTimeFormat.format(new Date(r.created_at))} by ${r.reporter?.full_name || 'an unnamed user'}`}
      footer={
        isOpen ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={!!busy}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              onClick={() => void submit('dismissed')}
              loading={busy === 'dismissed'}
              disabled={!!busy}
              leftIcon={<XCircle className="size-4" aria-hidden="true" />}
            >
              Dismiss
            </Button>
            <Button
              onClick={() => void submit('resolved')}
              loading={busy === 'resolved'}
              disabled={!!busy}
              leftIcon={<CheckCircle2 className="size-4" aria-hidden="true" />}
            >
              Mark resolved
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={!!busy}>
              Close
            </Button>
            <Button
              variant="secondary"
              onClick={() => void handleReopen()}
              loading={busy === 'reopen'}
              disabled={!!busy}
              leftIcon={<RotateCcw className="size-4" aria-hidden="true" />}
            >
              Reopen
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <div className="rounded-control border border-border p-3">
          <ReportTargetSummary report={r} full />
        </div>

        <div>
          <h3 className="text-sm font-semibold text-fg">Reporter's details</h3>
          <p className="mt-1 text-sm break-words whitespace-pre-line text-fg-muted">{r.details || 'No details given.'}</p>
        </div>

        {isOpen ? (
          <form id={formId} onSubmit={(e: FormEvent) => e.preventDefault()} noValidate>
            <Textarea
              label="Note to the reporter"
              hint="Required. Explain what was fixed, or why the report was dismissed."
              rows={4}
              maxLength={2000}
              showCount
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={error ?? undefined}
            />
          </form>
        ) : (
          <div className="rounded-control border border-border bg-surface-muted p-3 text-sm">
            <p className="font-medium text-fg">
              {REPORT_STATUS_LABELS[r.status]}
              {r.resolved_at && ` ${dateTimeFormat.format(new Date(r.resolved_at))}`}
              {r.resolver?.full_name && ` by ${r.resolver.full_name}`}
            </p>
            {r.admin_note && <p className="mt-1 break-words whitespace-pre-line text-fg-muted">{r.admin_note}</p>}
            {error && (
              <p role="alert" className="mt-2 text-danger-700">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
