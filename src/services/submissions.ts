import type { PostgrestError } from '@supabase/supabase-js'
import { MAX_UPLOAD_BYTES, PDF_MIME, sha256Hex, validatePdfFile } from '../lib/pdfFile'
import { submissionSchema, type SubmissionFormValues } from '../lib/submissionSchemas'
import { supabase } from '../lib/supabase'
import { isResourceType, type ResourceType } from './browse'
import { ServiceError } from './academic'

export type SubmissionStatus = 'pending' | 'approved' | 'rejected'
export const SUBMISSION_STATUSES: readonly SubmissionStatus[] = ['pending', 'approved', 'rejected']
export const STATUS_LABELS: Record<SubmissionStatus, string> = {
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
}

export interface SubmissionSummary {
  id: string
  title: string
  resource_type: ResourceType
  status: SubmissionStatus
  submitted_at: string
  subject: { code: string; name: string }
}

export interface SubmissionDetail extends SubmissionSummary {
  description: string | null
  storage_path: string
  file_size_bytes: number
  rejection_reason: string | null
  reviewed_at: string | null
  unit_id: string | null
  /** Parent chain for pre-filling the edit form. */
  department_id: string
  regulation_id: string
  semester_id: string
  subject_id: string
  unit: { unit_number: number; title: string } | null
}

export interface StatusCounts {
  pending: number
  approved: number
  rejected: number
  total: number
}

const UPLOAD_ERRORS: Record<string, string> = {
  invalid_mime_type: 'Only PDF files can be uploaded.',
  'Payload too large': 'File is too large. Maximum size is 20 MB.',
  EntityTooLarge: 'File is too large. Maximum size is 20 MB.',
}

const FILE_TRIGGER_ERRORS: Record<string, string> = {
  file_missing: 'The uploaded file could not be found. Please upload it again.',
  file_owner: 'The uploaded file does not belong to your account.',
  file_type: 'The uploaded file is not a PDF.',
  file_size: 'The uploaded file did not arrive intact. Please upload it again.',
  file_too_large: 'This PDF is larger than the current upload limit set by the administrators.',
}

function asStatus(v: string): SubmissionStatus {
  return (SUBMISSION_STATUSES as readonly string[]).includes(v) ? (v as SubmissionStatus) : 'pending'
}

function mapDbError(error: PostgrestError): ServiceError {
  if (error.code === '23505') {
    return new ServiceError('You have already submitted this file.', { field: 'file', code: error.code })
  }
  if (error.code === '23514' && error.hint && FILE_TRIGGER_ERRORS[error.hint]) {
    return new ServiceError(FILE_TRIGGER_ERRORS[error.hint], { field: 'file', code: error.code })
  }
  if (error.code === '42501' || /row-level security/i.test(error.message)) {
    return new ServiceError('Only approved contributors can submit resources.', { code: '42501' })
  }
  if (error.code === '23503') {
    return new ServiceError('The selected subject or unit no longer exists. Refresh and try again.', { code: error.code })
  }
  if (/fetch|network/i.test(error.message)) {
    return new ServiceError('Could not reach the server. Check your connection and try again.')
  }
  return new ServiceError('Could not save your submission. Please try again.', { code: error.code })
}

async function currentUserId(): Promise<{ uid: string; token: string }> {
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session) throw new ServiceError('Please sign in again.')
  return { uid: session.user.id, token: session.access_token }
}

function parseValues(values: SubmissionFormValues) {
  const res = submissionSchema.safeParse(values)
  if (!res.success) {
    const issue = res.error.issues[0]
    throw new ServiceError(issue?.message ?? 'Check the form.', { field: String(issue?.path[0] ?? '') })
  }
  return res.data
}

async function checkFile(file: File) {
  const problem = await validatePdfFile(file)
  if (problem) throw new ServiceError(problem, { field: 'file' })
}

async function assertNotDuplicate(uid: string, sha: string, excludeId?: string) {
  let q = supabase.from('resource_submissions').select('id').eq('contributor_id', uid).eq('file_sha256', sha).limit(1)
  if (excludeId) q = q.neq('id', excludeId)
  const { data, error } = await q
  if (error) throw mapDbError(error)
  if (data && data.length > 0) throw new ServiceError('You have already submitted this file.', { field: 'file' })
}

/**
 * Uploads with progress events (supabase-js storage upload has no progress
 * callback). Storage RLS only allows pending/{own uid}/*.pdf.
 */
function uploadWithProgress(path: string, file: File, token: string, onProgress?: (pct: number) => void) {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/resources/${path}`
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY)
    xhr.setRequestHeader('Content-Type', PDF_MIME)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.setRequestHeader('cache-control', '3600')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
        return
      }
      let message = 'Upload failed. Please try again.'
      try {
        const body = JSON.parse(xhr.responseText) as { error?: string; message?: string; statusCode?: string }
        message =
          UPLOAD_ERRORS[body.error ?? ''] ??
          UPLOAD_ERRORS[body.message ?? ''] ??
          (xhr.status === 403 || body.statusCode === '403'
            ? 'Only approved contributors can upload files.'
            : xhr.status === 413
              ? UPLOAD_ERRORS.EntityTooLarge
              : message)
      } catch {
        /* keep default */
      }
      reject(new ServiceError(message, { field: 'file' }))
    }
    xhr.onerror = () => reject(new ServiceError('Upload failed: could not reach the server.', { field: 'file' }))
    xhr.send(file)
  })
}

/** Best-effort removal of an uploaded file that no submission references. */
async function removeFile(path: string): Promise<boolean> {
  const { error } = await supabase.storage.from('resources').remove([path])
  return !error
}

function newPath(uid: string) {
  return `pending/${uid}/${crypto.randomUUID()}.pdf`
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------
export async function createSubmission(
  values: SubmissionFormValues,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<{ id: string }> {
  const v = parseValues(values)
  await checkFile(file)
  const { uid, token } = await currentUserId()
  const sha = await sha256Hex(file)
  await assertNotDuplicate(uid, sha)

  const path = newPath(uid)
  await uploadWithProgress(path, file, token, onProgress)

  const { data, error } = await supabase
    .from('resource_submissions')
    .insert({
      contributor_id: uid,
      subject_id: v.subject,
      unit_id: v.resource_type === 'syllabus' ? null : v.unit,
      resource_type: v.resource_type,
      title: v.title,
      description: v.description || null,
      storage_path: path,
      file_size_bytes: file.size,
      mime_type: PDF_MIME,
      file_sha256: sha,
    })
    .select('id')
    .single()

  if (error || !data) {
    await removeFile(path) // avoid an orphaned upload
    throw error ? mapDbError(error) : new ServiceError('Could not save your submission. Please try again.')
  }
  return data
}

/**
 * Edits a pending or rejected submission. Editing a rejected one returns it to
 * pending (database trigger). Optionally replaces the PDF: the new file is
 * uploaded first, the row is switched to it, then the old file is removed.
 */
export async function updateSubmission(
  current: Pick<SubmissionDetail, 'id' | 'storage_path'>,
  values: SubmissionFormValues,
  replacement: File | null,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const v = parseValues(values)
  const fields = {
    subject_id: v.subject,
    unit_id: v.resource_type === 'syllabus' ? null : v.unit,
    resource_type: v.resource_type,
    title: v.title,
    description: v.description || null,
  }

  if (!replacement) {
    const { data, error } = await supabase
      .from('resource_submissions')
      .update(fields)
      .eq('id', current.id)
      .select('id')
      .maybeSingle()
    if (error) throw mapDbError(error)
    if (!data) throw new ServiceError('This submission can no longer be edited (it may already be approved).')
    return
  }

  await checkFile(replacement)
  const { uid, token } = await currentUserId()
  const sha = await sha256Hex(replacement)
  await assertNotDuplicate(uid, sha, current.id)

  const path = newPath(uid)
  await uploadWithProgress(path, replacement, token, onProgress)

  const { data, error } = await supabase
    .from('resource_submissions')
    .update({ ...fields, storage_path: path, file_size_bytes: replacement.size, mime_type: PDF_MIME, file_sha256: sha })
    .eq('id', current.id)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    await removeFile(path)
    if (error) throw mapDbError(error)
    throw new ServiceError('This submission can no longer be edited (it may already be approved).')
  }
  // Old file is no longer referenced; if removal fails an admin can clean it up later.
  await removeFile(current.storage_path)
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------
const SUMMARY_SELECT = 'id, title, resource_type, status, submitted_at, subjects!inner(code, name)'

export async function listMySubmissions(
  status: SubmissionStatus | undefined,
  page: number,
  pageSize: number,
): Promise<{ rows: SubmissionSummary[]; total: number }> {
  const { uid } = await currentUserId()
  const from = (page - 1) * pageSize
  let q = supabase
    .from('resource_submissions')
    .select(SUMMARY_SELECT, { count: 'exact' })
    .eq('contributor_id', uid)
    .order('submitted_at', { ascending: false })
  if (status) q = q.eq('status', status)
  const { data, error, count } = await q.range(from, from + pageSize - 1)
  if (error) throw mapDbError(error)
  return {
    rows: (data ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      resource_type: isResourceType(r.resource_type) ? r.resource_type : 'notes',
      status: asStatus(r.status),
      submitted_at: r.submitted_at,
      subject: { code: r.subjects.code, name: r.subjects.name },
    })),
    total: count ?? 0,
  }
}

export async function getMyStatusCounts(): Promise<StatusCounts> {
  const { uid } = await currentUserId()
  const count = async (status?: SubmissionStatus) => {
    let q = supabase.from('resource_submissions').select('id', { count: 'exact', head: true }).eq('contributor_id', uid)
    if (status) q = q.eq('status', status)
    const { count: n, error } = await q
    if (error) throw mapDbError(error)
    return n ?? 0
  }
  const [pending, approved, rejected, total] = await Promise.all([
    count('pending'),
    count('approved'),
    count('rejected'),
    count(),
  ])
  return { pending, approved, rejected, total }
}

export async function getMySubmission(id: string): Promise<SubmissionDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await supabase
    .from('resource_submissions')
    .select(
      'id, title, description, resource_type, status, submitted_at, storage_path, file_size_bytes, rejection_reason, reviewed_at, unit_id, subject_id, units(unit_number, title), subjects!inner(code, name, semester_id, semesters!inner(regulation_id, regulations!inner(department_id)))',
    )
    .eq('id', id)
    .maybeSingle()
  if (error) throw mapDbError(error)
  if (!data) return null
  const sem = data.subjects.semesters
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    resource_type: isResourceType(data.resource_type) ? data.resource_type : 'notes',
    status: asStatus(data.status),
    submitted_at: data.submitted_at,
    storage_path: data.storage_path,
    file_size_bytes: data.file_size_bytes,
    rejection_reason: data.rejection_reason,
    reviewed_at: data.reviewed_at,
    unit_id: data.unit_id,
    subject_id: data.subject_id,
    semester_id: data.subjects.semester_id,
    regulation_id: sem.regulation_id,
    department_id: sem.regulations.department_id,
    subject: { code: data.subjects.code, name: data.subjects.name },
    unit: data.units ? { unit_number: data.units.unit_number, title: data.units.title } : null,
  }
}

/** Owner preview of their own pending/rejected file (storage RLS: own folder). */
export async function downloadMySubmissionFile(path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from('resources').download(path)
  if (error || !data) throw new ServiceError('The file could not be loaded. Please try again.')
  return new Uint8Array(await data.arrayBuffer())
}

/**
 * Current upload limit in bytes from platform_settings.max_upload_mb (1–20 MB).
 * The database enforces the same limit; this is only for the form.
 */
export async function getUploadLimitBytes(): Promise<number> {
  const { data } = await supabase.from('platform_settings').select('value').eq('key', 'max_upload_mb').maybeSingle()
  const mb = typeof data?.value === 'number' ? Math.min(20, Math.max(1, Math.floor(data.value))) : 20
  return Math.min(MAX_UPLOAD_BYTES, mb * 1024 * 1024)
}

export { MAX_UPLOAD_BYTES }
