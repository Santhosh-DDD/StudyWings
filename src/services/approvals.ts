import type { PostgrestError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { ServiceError } from './academic'
import { isResourceType, type ResourceType } from './browse'

/** Admin review queue, published-resource management and storage reconciliation. */

export interface PendingSubmission {
  id: string
  title: string
  description: string | null
  resource_type: ResourceType
  submitted_at: string
  /** Version reviewed by the admin; approval fails if the row changes after this. */
  updated_at: string
  storage_path: string
  file_size_bytes: number
  contributor: string
  subject: { code: string; name: string }
  unit: { unit_number: number; title: string } | null
}

export interface AdminResource {
  id: string
  title: string
  resource_type: ResourceType
  allow_download: boolean
  published_at: string
  deleted_at: string | null
  file_size_bytes: number
  subject: { code: string; name: string }
}

export type ReconciliationKind = 'resource_file_missing' | 'submission_file_missing' | 'orphaned_file'

export interface ReconciliationItem {
  kind: ReconciliationKind
  ref_id: string
  storage_path: string
  detail: string
  created_at: string
}

const HINT_MESSAGES: Record<string, string> = {
  not_pending: 'This submission was already reviewed. Refresh the queue.',
  not_found: 'This submission no longer exists. Refresh the queue.',
  file_missing: 'The uploaded file is missing, so it cannot be published. Reject it with a reason so the contributor can re-upload.',
  file_invalid: 'The uploaded file does not match the submission details, so it cannot be published.',
  submission_changed: 'The contributor changed this submission while you were reviewing it. Nothing was published. Refresh the queue and review it again.',
  reason_required: 'Enter a reason for the rejection.',
  reason_too_long: 'Keep the reason under 1000 characters.',
}

function mapError(error: PostgrestError, fallback: string): ServiceError {
  if (error.hint && HINT_MESSAGES[error.hint]) {
    return new ServiceError(HINT_MESSAGES[error.hint], {
      code: error.hint,
      field: error.hint.startsWith('reason') ? 'reason' : undefined,
    })
  }
  if (error.code === '42501') return new ServiceError('Only administrators can do this.', { code: error.code })
  if (/fetch|network/i.test(error.message)) return new ServiceError('Could not reach the server. Check your connection and try again.')
  return new ServiceError(fallback, { code: error.code })
}

function range(page: number, pageSize: number): [number, number] {
  const from = Math.max(0, (page - 1) * pageSize)
  return [from, from + pageSize - 1]
}

// ---------------------------------------------------------------------------
// Review queue
// ---------------------------------------------------------------------------
export async function listPendingSubmissions(page: number, pageSize: number) {
  const { data, error, count } = await supabase
    .from('resource_submissions')
    .select(
      'id, title, description, resource_type, submitted_at, updated_at, storage_path, file_size_bytes, contributor:profiles!resource_submissions_contributor_id_fkey(full_name), subjects!inner(code, name), units(unit_number, title)',
      { count: 'exact' },
    )
    .eq('status', 'pending')
    .order('submitted_at', { ascending: true })
    .range(...range(page, pageSize))
  if (error) throw mapError(error, 'Could not load the review queue.')
  const rows: PendingSubmission[] = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    resource_type: isResourceType(r.resource_type) ? r.resource_type : 'notes',
    submitted_at: r.submitted_at,
    updated_at: r.updated_at,
    storage_path: r.storage_path,
    file_size_bytes: r.file_size_bytes,
    contributor: r.contributor?.full_name || 'Unnamed contributor',
    subject: { code: r.subjects.code, name: r.subjects.name },
    unit: r.units ? { unit_number: r.units.unit_number, title: r.units.title } : null,
  }))
  return { rows, total: count ?? 0 }
}

export async function approveSubmission(id: string, reviewedUpdatedAt: string, allowDownload: boolean): Promise<string> {
  const { data, error } = await supabase.rpc('approve_submission', {
    p_submission_id: id,
    p_expected_updated_at: reviewedUpdatedAt,
    p_allow_download: allowDownload,
  })
  if (error) throw mapError(error, 'Could not approve the submission. Nothing was published.')
  return data as string
}

export async function rejectSubmission(id: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('reject_submission', { p_submission_id: id, p_reason: reason })
  if (error) throw mapError(error, 'Could not reject the submission.')
}

/** Admin preview (storage RLS: admins may read the bucket). */
export async function downloadSubmissionFile(path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from('resources').download(path)
  if (error || !data) throw new ServiceError('The PDF could not be loaded. The file may be missing.')
  return new Uint8Array(await data.arrayBuffer())
}

// ---------------------------------------------------------------------------
// Published resources
// ---------------------------------------------------------------------------
function cleanSearch(search?: string) {
  return (search ?? '').replace(/[,()*%\\:"']/g, ' ').trim().slice(0, 100)
}

export async function listAdminResources(view: 'active' | 'deleted', page: number, pageSize: number, search?: string) {
  let q = supabase
    .from('resources')
    .select('id, title, resource_type, allow_download, published_at, deleted_at, file_size_bytes, subjects!inner(code, name)', {
      count: 'exact',
    })
    .order(view === 'deleted' ? 'deleted_at' : 'published_at', { ascending: false })
  q = view === 'deleted' ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null)
  const s = cleanSearch(search)
  if (s) q = q.ilike('title', `%${s}%`)
  const { data, error, count } = await q.range(...range(page, pageSize))
  if (error) throw mapError(error, 'Could not load resources.')
  const rows: AdminResource[] = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    resource_type: isResourceType(r.resource_type) ? r.resource_type : 'notes',
    allow_download: r.allow_download,
    published_at: r.published_at,
    deleted_at: r.deleted_at,
    file_size_bytes: r.file_size_bytes,
    subject: { code: r.subjects.code, name: r.subjects.name },
  }))
  return { rows, total: count ?? 0 }
}

async function updateResource(id: string, patch: { deleted_at?: string | null; deleted_by?: string | null; allow_download?: boolean }) {
  const { data, error } = await supabase.from('resources').update(patch).eq('id', id).select('id').maybeSingle()
  if (error) throw mapError(error, 'Could not update the resource.')
  if (!data) throw new ServiceError('The resource was not found or you do not have permission to change it.')
}

/** Soft delete: hidden from students immediately; file kept so it can be restored. */
export async function softDeleteResource(id: string): Promise<void> {
  const { data } = await supabase.auth.getUser()
  await updateResource(id, { deleted_at: new Date().toISOString(), deleted_by: data.user?.id ?? null })
}

export async function restoreResource(id: string): Promise<void> {
  await updateResource(id, { deleted_at: null, deleted_by: null })
}

export async function setResourceDownload(id: string, allow: boolean): Promise<void> {
  await updateResource(id, { allow_download: allow })
}

// ---------------------------------------------------------------------------
// Storage reconciliation
// ---------------------------------------------------------------------------
export async function getReconciliationReport(): Promise<ReconciliationItem[]> {
  const { data, error } = await supabase.rpc('storage_reconciliation_report')
  if (error) throw mapError(error, 'Could not load the storage report.')
  return (data ?? []) as ReconciliationItem[]
}

/** Deletes an unreferenced file (storage RLS refuses files used by a live resource). */
export async function deleteOrphanFile(path: string): Promise<void> {
  const { data, error } = await supabase.storage.from('resources').remove([path])
  if (error) throw new ServiceError('Could not delete the file. Please try again.')
  if (!data || data.length === 0) throw new ServiceError('The file was not deleted (it may be in use or already removed).')
}
