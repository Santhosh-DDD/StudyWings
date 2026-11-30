import type { PostgrestError } from '@supabase/supabase-js'
import { z } from 'zod'
import { supabase } from '../lib/supabase'
import type { Role } from '../context/auth'

/**
 * Admin-only operations. Every call goes through a SECURITY DEFINER function
 * or RLS policy that checks is_admin() on the server; the UI checks are UX only.
 */

export class AdminError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AdminError'
  }
}

const HINT_MESSAGES: Record<string, string> = {
  self: 'You cannot change your own role or deactivate your own account.',
  last_admin: 'At least one active admin is required. Promote another admin first.',
  ai_daily_limit: 'The daily AI limit must be a whole number from 0 to 1000.',
  max_upload_mb: 'The maximum upload size must be a whole number from 1 to 20 MB.',
}

function fail(error: PostgrestError, what: string): never {
  if (error.hint && HINT_MESSAGES[error.hint]) throw new AdminError(HINT_MESSAGES[error.hint])
  if (/fetch|network/i.test(error.message)) {
    throw new AdminError('Could not reach the server. Check your connection and try again.')
  }
  if (error.code === '42501') throw new AdminError('Only administrators can do this.')
  if (error.code === 'P0002') throw new AdminError('That record no longer exists. Refresh and try again.')
  if (error.code === 'P0001' && /already reviewed/i.test(error.message)) {
    throw new AdminError('This request has already been reviewed. Refresh to see its status.')
  }
  throw new AdminError(`Could not ${what}. Please try again.`)
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
const Count = z.coerce.number().int().nonnegative()

const StatsSchema = z.object({
  users_by_role: z.object({ student: Count, contributor: Count, admin: Count, inactive: Count, total: Count }),
  resources: z.object({ published: Count, deleted: Count }),
  submissions_by_status: z.object({ pending: Count, approved: Count, rejected: Count }),
  pending_contributor_requests: Count,
  open_reports: Count,
  ai_calls_today: Count,
  ai_calls_7d: Count,
})
export type AdminStats = z.infer<typeof StatsSchema>

export async function getAdminStats(): Promise<AdminStats> {
  const { data, error } = await supabase.rpc('admin_stats')
  if (error) fail(error, 'load statistics')
  const parsed = StatsSchema.safeParse(data)
  if (!parsed.success) throw new AdminError('Statistics came back in an unexpected format.')
  return parsed.data
}

export interface AuditEntry {
  id: string
  action: string
  entityType: string
  entityId: string | null
  actorName: string | null
  createdAt: string
}

export async function listRecentAudit(limit = 10): Promise<AuditEntry[]> {
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('id, action, entity_type, entity_id, created_at, profiles(full_name)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) fail(error, 'load recent activity')
  return (data ?? []).map((r) => ({
    id: r.id,
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    actorName: r.profiles?.full_name ?? null,
    createdAt: r.created_at,
  }))
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
export type RequestStatus = 'pending' | 'approved' | 'rejected'

export interface AdminUser {
  id: string
  email: string
  fullName: string | null
  role: Role
  isActive: boolean
  createdAt: string
  lastSignInAt: string | null
  request: { id: string; status: RequestStatus; message: string | null; createdAt: string } | null
}

export interface UserFilters {
  search: string
  role: Role | ''
  requestStatus: RequestStatus | ''
  page: number
  pageSize: number
}

const ROLES: readonly Role[] = ['student', 'contributor', 'admin']
const REQUEST_STATUSES: readonly RequestStatus[] = ['pending', 'approved', 'rejected']

export async function listUsers(f: UserFilters): Promise<{ rows: AdminUser[]; total: number }> {
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_search: f.search.trim().slice(0, 100) || undefined,
    p_role: f.role || undefined,
    p_request_status: f.requestStatus || undefined,
    p_limit: f.pageSize,
    p_offset: Math.max(0, (f.page - 1) * f.pageSize),
  })
  if (error) fail(error, 'load users')
  const rows = (data ?? []).map((r) => ({
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    role: ROLES.includes(r.role as Role) ? (r.role as Role) : 'student',
    isActive: r.is_active,
    createdAt: r.created_at,
    lastSignInAt: r.last_sign_in_at,
    request:
      r.request_id && REQUEST_STATUSES.includes(r.request_status as RequestStatus)
        ? {
            id: r.request_id,
            status: r.request_status as RequestStatus,
            message: r.request_message,
            createdAt: r.request_created_at,
          }
        : null,
  }))
  return { rows, total: Number(data?.[0]?.total_count ?? 0) }
}

export async function setUserRole(userId: string, role: Role): Promise<void> {
  const { error } = await supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role })
  if (error) fail(error, 'change the role')
}

export async function setUserActive(userId: string, active: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_set_user_active', { p_user_id: userId, p_active: active })
  if (error) fail(error, active ? 'reactivate the account' : 'deactivate the account')
}

export const rejectReasonSchema = z.object({
  reason: z.string().trim().min(3, 'Give a short reason (at least 3 characters).').max(1000, 'Use at most 1000 characters.'),
})

export async function reviewContributorRequest(requestId: string, approve: boolean, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('review_contributor_request', {
    p_request_id: requestId,
    p_approve: approve,
    p_reason: approve ? undefined : reason?.trim(),
  })
  if (error) fail(error, approve ? 'approve the request' : 'reject the request')
}

// ---------------------------------------------------------------------------
// AI usage
// ---------------------------------------------------------------------------
const AiUsageSchema = z.object({
  days: Count,
  daily: z.array(z.object({ date: z.string(), calls: Count, cache_hits: Count, failures: Count })),
  totals: z.object({
    calls: Count,
    successes: Count,
    cache_hits: Count,
    failures: Count,
    quota_refusals: Count,
    input_tokens: Count,
    output_tokens: Count,
  }),
  top_users: z.array(
    z.object({
      user_id: z.string(),
      email: z.string().nullable(),
      full_name: z.string().nullable(),
      calls: Count,
      cache_hits: Count,
    }),
  ),
})
export type AiUsage = z.infer<typeof AiUsageSchema>

export async function getAiUsage(days = 30): Promise<AiUsage> {
  const { data, error } = await supabase.rpc('admin_ai_usage', { p_days: days })
  if (error) fail(error, 'load AI usage')
  const parsed = AiUsageSchema.safeParse(data)
  if (!parsed.success) throw new AdminError('AI usage came back in an unexpected format.')
  return parsed.data
}

// ---------------------------------------------------------------------------
// Platform settings
// ---------------------------------------------------------------------------
export interface PlatformSetting {
  key: string
  value: unknown
  description: string | null
  updatedAt: string
}

export async function listSettings(): Promise<PlatformSetting[]> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('key, value, description, updated_at')
    .order('key')
  if (error) fail(error, 'load settings')
  return (data ?? []).map((s) => ({ key: s.key, value: s.value, description: s.description, updatedAt: s.updated_at }))
}

export const NUMERIC_SETTINGS = {
  ai_daily_limit: { label: 'Daily AI generations per user', min: 0, max: 1000, unit: 'per day' },
  max_upload_mb: { label: 'Maximum PDF upload size', min: 1, max: 20, unit: 'MB' },
} as const
export type NumericSettingKey = keyof typeof NUMERIC_SETTINGS

export function settingSchema(key: NumericSettingKey) {
  const { min, max } = NUMERIC_SETTINGS[key]
  return z.object({
    value: z.coerce
      .number({ message: 'Enter a number.' })
      .int('Use a whole number.')
      .min(min, `Use a value from ${min} to ${max}.`)
      .max(max, `Use a value from ${min} to ${max}.`),
  })
}

/** RLS allows only admins to update; the validation trigger re-checks the range. */
export async function updateNumericSetting(key: NumericSettingKey, value: number): Promise<void> {
  const parsed = settingSchema(key).parse({ value })
  const { data, error } = await supabase
    .from('platform_settings')
    .update({ value: parsed.value })
    .eq('key', key)
    .select('key')
  if (error) fail(error, 'save the setting')
  if (!data || data.length === 0) throw new AdminError('Only administrators can change settings.')
}
