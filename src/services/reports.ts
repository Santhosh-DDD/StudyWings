import type { PostgrestError } from '@supabase/supabase-js'
import { z } from 'zod'
import { supabase } from '../lib/supabase'
import type { Paged } from './browse'

/**
 * Content reports (content_reports). RLS: users insert and read only their own
 * rows; admins read all and may update status/admin_note. resolved_by and
 * resolved_at are set by a trigger, and every update is written to
 * admin_audit_logs by the audit trigger.
 */

export type ReportTarget = 'resource' | 'subject' | 'practice_question'
export type ReportReason = 'incorrect_material' | 'broken_pdf' | 'wrong_syllabus' | 'wrong_ai_answer'
export type ReportStatus = 'open' | 'resolved' | 'dismissed'

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  incorrect_material: 'Incorrect material',
  broken_pdf: 'Broken PDF',
  wrong_syllabus: 'Wrong syllabus',
  wrong_ai_answer: 'Wrong AI answer',
}

export const REPORT_TARGET_LABELS: Record<ReportTarget, string> = {
  resource: 'Resource',
  subject: 'Syllabus',
  practice_question: 'AI question',
}

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'Open',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
}

/** Reasons offered for each kind of content (first one is the default). */
export const REASONS_FOR_TARGET: Record<ReportTarget, readonly ReportReason[]> = {
  resource: ['incorrect_material', 'broken_pdf', 'wrong_syllabus'],
  subject: ['wrong_syllabus', 'incorrect_material'],
  practice_question: ['wrong_ai_answer', 'incorrect_material'],
}

const REASONS = ['incorrect_material', 'broken_pdf', 'wrong_syllabus', 'wrong_ai_answer'] as const
const TARGETS = ['resource', 'subject', 'practice_question'] as const
const STATUSES = ['open', 'resolved', 'dismissed'] as const

export const isReportReason = (v: string | null): v is ReportReason => !!v && (REASONS as readonly string[]).includes(v)
export const isReportTarget = (v: string | null): v is ReportTarget => !!v && (TARGETS as readonly string[]).includes(v)
export const isReportStatus = (v: string | null): v is ReportStatus => !!v && (STATUSES as readonly string[]).includes(v)

const TARGET_COLUMN: Record<ReportTarget, 'resource_id' | 'subject_id' | 'practice_question_id'> = {
  resource: 'resource_id',
  subject: 'subject_id',
  practice_question: 'practice_question_id',
}

export const reportSchema = z
  .object({
    target: z.enum(TARGETS),
    targetId: z.string().uuid('Invalid item.'),
    reason: z.enum(REASONS, { message: 'Choose a reason.' }),
    details: z.string().trim().max(2000, 'Use at most 2000 characters.'),
  })
  .refine((v) => REASONS_FOR_TARGET[v.target].includes(v.reason), {
    path: ['reason'],
    message: 'Choose a reason that fits this content.',
  })

export const resolutionSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  note: z
    .string()
    .trim()
    .min(1, 'Add a note for the student.')
    .max(2000, 'Use at most 2000 characters.'),
})

export class ReportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ReportError'
  }
}

function fail(error: PostgrestError, what: string): never {
  if (/fetch|network/i.test(error.message)) {
    throw new ReportError('Could not reach the server. Check your connection and try again.')
  }
  throw new ReportError(`Could not ${what}. Please try again.`)
}

function range(page: number, pageSize: number): [number, number] {
  const from = Math.max(0, (page - 1) * pageSize)
  return [from, from + pageSize - 1]
}

// ---------------------------------------------------------------------------
// Filing a report
// ---------------------------------------------------------------------------
export async function createReport(input: z.input<typeof reportSchema>): Promise<void> {
  const v = reportSchema.parse(input)
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new ReportError('Please sign in to report content.')

  const column = TARGET_COLUMN[v.target]
  const { error } = await supabase.from('content_reports').insert({
    reporter_id: userData.user.id,
    target_type: v.target,
    resource_id: column === 'resource_id' ? v.targetId : null,
    subject_id: column === 'subject_id' ? v.targetId : null,
    practice_question_id: column === 'practice_question_id' ? v.targetId : null,
    reason: v.reason,
    details: v.details || null,
  })
  if (error) {
    // Partial unique index: one open report per user per item.
    if (error.code === '23505') {
      throw new ReportError('You already have an open report for this. You can follow it in My reports.')
    }
    fail(error, 'send your report')
  }
}

// ---------------------------------------------------------------------------
// Listing
// ---------------------------------------------------------------------------
interface TargetRefs {
  resource: { id: string; title: string } | null
  subject: { id: string; code: string; name: string } | null
  question: { id: string; question: string; topic: string } | null
}

export interface ReportRow extends TargetRefs {
  id: string
  target_type: ReportTarget
  reason: ReportReason
  details: string | null
  status: ReportStatus
  admin_note: string | null
  resolved_at: string | null
  created_at: string
}

export interface AdminReportRow extends ReportRow {
  reporter: { id: string; full_name: string | null } | null
  resolver: { full_name: string | null } | null
}

const BASE_COLUMNS = `
  id, target_type, reason, details, status, admin_note, resolved_at, created_at,
  resource:resources!content_reports_resource_id_fkey(id, title),
  subject:subjects!content_reports_subject_id_fkey(id, code, name),
  question:practice_questions!content_reports_practice_question_id_fkey(id, question, topic)
`

export interface ReportFilters {
  status?: ReportStatus
  target?: ReportTarget
  reason?: ReportReason
}

/** The signed-in user's own reports, newest first. */
export async function listMyReports(page: number, pageSize: number, status?: ReportStatus): Promise<Paged<ReportRow>> {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new ReportError('Please sign in to see your reports.')
  let q = supabase
    .from('content_reports')
    .select(BASE_COLUMNS, { count: 'exact' })
    .eq('reporter_id', userData.user.id)
    .order('created_at', { ascending: false })
    .range(...range(page, pageSize))
  if (status) q = q.eq('status', status)
  const { data, error, count } = await q
  if (error) fail(error, 'load your reports')
  return { rows: (data ?? []) as unknown as ReportRow[], total: count ?? 0 }
}

/** Admin queue (RLS: admins only see all rows). */
export async function listAdminReports(
  filters: ReportFilters,
  page: number,
  pageSize: number,
): Promise<Paged<AdminReportRow>> {
  let q = supabase
    .from('content_reports')
    .select(
      `${BASE_COLUMNS},
       reporter:profiles!content_reports_reporter_id_fkey(id, full_name),
       resolver:profiles!content_reports_resolved_by_fkey(full_name)`,
      { count: 'exact' },
    )
    .order('created_at', { ascending: filters.status === 'open' })
    .range(...range(page, pageSize))
  if (filters.status) q = q.eq('status', filters.status)
  if (filters.target) q = q.eq('target_type', filters.target)
  if (filters.reason) q = q.eq('reason', filters.reason)
  const { data, error, count } = await q
  if (error) fail(error, 'load reports')
  return { rows: (data ?? []) as unknown as AdminReportRow[], total: count ?? 0 }
}

// ---------------------------------------------------------------------------
// Admin resolution (RLS: admin update; trigger sets resolver and audits)
// ---------------------------------------------------------------------------
export async function resolveReport(
  id: string,
  input: z.input<typeof resolutionSchema>,
): Promise<void> {
  const v = resolutionSchema.parse(input)
  const { data, error } = await supabase
    .from('content_reports')
    .update({ status: v.status, admin_note: v.note })
    .eq('id', id)
    .eq('status', 'open') // never overwrite a report another admin already closed
    .select('id')
  if (error) fail(error, 'update the report')
  if (!data || data.length === 0) {
    throw new ReportError('This report was already closed or you do not have permission to change it. Refresh the list.')
  }
}

/** Reopen a closed report (clears resolver; audited). */
export async function reopenReport(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('content_reports')
    .update({ status: 'open' })
    .eq('id', id)
    .neq('status', 'open')
    .select('id')
  if (error) fail(error, 'reopen the report')
  if (!data || data.length === 0) throw new ReportError('This report is already open or could not be changed.')
}
