import type { PostgrestError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

/**
 * Public read-only catalog and resource queries.
 * Resources: only published (approved) records that are not soft-deleted.
 * RLS already hides deleted rows from students; the explicit filter also keeps
 * admins' browsing view identical to what students see.
 */

export type ResourceType = 'notes' | 'pyq' | 'syllabus'
export const RESOURCE_TYPES: readonly ResourceType[] = ['notes', 'pyq', 'syllabus']
export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  notes: 'Notes',
  pyq: 'PYQ',
  syllabus: 'Syllabus',
}

export function isResourceType(v: string | null | undefined): v is ResourceType {
  return !!v && (RESOURCE_TYPES as readonly string[]).includes(v)
}

export interface CatalogRef {
  id: string
  code: string
  name: string | null
}

export interface DepartmentInfo {
  id: string
  code: string
  name: string
  description: string | null
}

export interface RegulationWithSemesters {
  id: string
  code: string
  name: string | null
  effective_year: number | null
  semesters: { id: string; number: number }[]
}

export interface SemesterContext {
  id: string
  number: number
  regulation: CatalogRef
  department: CatalogRef
}

export interface SubjectSummary {
  id: string
  code: string
  name: string
  credits: number | null
}

export interface SubjectDetail extends SubjectSummary {
  description: string | null
  semester: { id: string; number: number }
  regulation: CatalogRef
  department: CatalogRef
}

export interface SyllabusUnit {
  id: string
  unit_number: number
  title: string
  topics: { id: string; position: number; title: string }[]
}

export interface ResourceSummary {
  id: string
  title: string
  description: string | null
  resource_type: ResourceType
  file_size_bytes: number
  allow_download: boolean
  published_at: string
  unit_id: string | null
  subject: { id: string; code: string; name: string }
}

export interface Paged<T> {
  rows: T[]
  total: number
}

export class BrowseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BrowseError'
  }
}

function fail(error: PostgrestError, what: string): never {
  if (/fetch|network/i.test(error.message)) {
    throw new BrowseError('Could not reach the server. Check your connection and try again.')
  }
  throw new BrowseError(`Could not load ${what}. Please try again.`)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Malformed ids in a URL are treated as "not found" instead of a server error. */
function isUuid(id: string): boolean {
  return UUID_RE.test(id)
}

function range(page: number, pageSize: number): [number, number] {
  const from = Math.max(0, (page - 1) * pageSize)
  return [from, from + pageSize - 1]
}

function cleanSearch(search?: string): string {
  return (search ?? '').replace(/[,()*%\\:"']/g, ' ').trim().slice(0, 100)
}

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------
export async function listDepartments(page: number, pageSize: number, search?: string): Promise<Paged<DepartmentInfo>> {
  let q = supabase.from('departments').select('id, code, name, description', { count: 'exact' }).order('name')
  const s = cleanSearch(search)
  if (s) q = q.or(`name.ilike.%${s}%,code.ilike.%${s}%`)
  const { data, error, count } = await q.range(...range(page, pageSize))
  if (error) fail(error, 'departments')
  return { rows: data ?? [], total: count ?? 0 }
}

export async function getDepartment(id: string): Promise<DepartmentInfo | null> {
  if (!isUuid(id)) return null
  const { data, error } = await supabase
    .from('departments')
    .select('id, code, name, description')
    .eq('id', id)
    .maybeSingle()
  if (error) fail(error, 'the department')
  return data
}

export async function listRegulationsWithSemesters(departmentId: string): Promise<RegulationWithSemesters[]> {
  const { data, error } = await supabase
    .from('regulations')
    .select('id, code, name, effective_year, semesters(id, number)')
    .eq('department_id', departmentId)
    .order('effective_year', { ascending: false, nullsFirst: false })
    .order('code')
    .order('number', { referencedTable: 'semesters' })
    .limit(50)
  if (error) fail(error, 'regulations')
  return data ?? []
}

// ---------------------------------------------------------------------------
// Semesters & subjects
// ---------------------------------------------------------------------------
export async function getSemesterContext(semesterId: string): Promise<SemesterContext | null> {
  if (!isUuid(semesterId)) return null
  const { data, error } = await supabase
    .from('semesters')
    .select('id, number, regulations!inner(id, code, name, departments!inner(id, code, name))')
    .eq('id', semesterId)
    .maybeSingle()
  if (error) fail(error, 'the semester')
  if (!data) return null
  const reg = data.regulations
  return {
    id: data.id,
    number: data.number,
    regulation: { id: reg.id, code: reg.code, name: reg.name },
    department: { id: reg.departments.id, code: reg.departments.code, name: reg.departments.name },
  }
}

export async function listSemesterSubjects(
  semesterId: string,
  page: number,
  pageSize: number,
): Promise<Paged<SubjectSummary>> {
  const { data, error, count } = await supabase
    .from('subjects')
    .select('id, code, name, credits', { count: 'exact' })
    .eq('semester_id', semesterId)
    .order('code')
    .range(...range(page, pageSize))
  if (error) fail(error, 'subjects')
  return { rows: data ?? [], total: count ?? 0 }
}

export async function getSubjectDetail(subjectId: string): Promise<SubjectDetail | null> {
  if (!isUuid(subjectId)) return null
  const { data, error } = await supabase
    .from('subjects')
    .select(
      'id, code, name, credits, description, semesters!inner(id, number, regulations!inner(id, code, name, departments!inner(id, code, name)))',
    )
    .eq('id', subjectId)
    .maybeSingle()
  if (error) fail(error, 'the subject')
  if (!data) return null
  const sem = data.semesters
  const reg = sem.regulations
  return {
    id: data.id,
    code: data.code,
    name: data.name,
    credits: data.credits,
    description: data.description,
    semester: { id: sem.id, number: sem.number },
    regulation: { id: reg.id, code: reg.code, name: reg.name },
    department: { id: reg.departments.id, code: reg.departments.code, name: reg.departments.name },
  }
}

export async function listSyllabus(subjectId: string): Promise<SyllabusUnit[]> {
  const { data, error } = await supabase
    .from('units')
    .select('id, unit_number, title, unit_topics(id, position, title)')
    .eq('subject_id', subjectId)
    .order('unit_number')
    .order('position', { referencedTable: 'unit_topics' })
    .limit(20)
  if (error) fail(error, 'the syllabus')
  return (data ?? []).map((u) => ({ id: u.id, unit_number: u.unit_number, title: u.title, topics: u.unit_topics }))
}

// ---------------------------------------------------------------------------
// Resources (published, non-deleted only)
// ---------------------------------------------------------------------------
export interface ResourceFilters {
  departmentId?: string
  regulationId?: string
  semesterId?: string
  subjectId?: string
  unitId?: string
  type?: ResourceType
  page: number
  pageSize: number
}

const RESOURCE_SELECT =
  'id, title, description, resource_type, file_size_bytes, allow_download, published_at, unit_id, subjects!inner(id, code, name, semester_id, semesters!inner(regulation_id, regulations!inner(department_id)))'

export async function listResources(f: ResourceFilters): Promise<Paged<ResourceSummary>> {
  let q = supabase
    .from('resources')
    .select(RESOURCE_SELECT, { count: 'exact' })
    .is('deleted_at', null)
    .order('published_at', { ascending: false })

  // Most specific filter wins; parents are implied.
  if (f.unitId) q = q.eq('unit_id', f.unitId)
  if (f.subjectId) q = q.eq('subject_id', f.subjectId)
  else if (f.semesterId) q = q.eq('subjects.semester_id', f.semesterId)
  else if (f.regulationId) q = q.eq('subjects.semesters.regulation_id', f.regulationId)
  else if (f.departmentId) q = q.eq('subjects.semesters.regulations.department_id', f.departmentId)
  if (f.type) q = q.eq('resource_type', f.type)

  const { data, error, count } = await q.range(...range(f.page, f.pageSize))
  if (error) fail(error, 'resources')
  return {
    rows: (data ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      resource_type: isResourceType(r.resource_type) ? r.resource_type : 'notes',
      file_size_bytes: r.file_size_bytes,
      allow_download: r.allow_download,
      published_at: r.published_at,
      unit_id: r.unit_id,
      subject: { id: r.subjects.id, code: r.subjects.code, name: r.subjects.name },
    })),
    total: count ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Single resource (published, non-deleted)
// ---------------------------------------------------------------------------
export interface ResourceDetail extends ResourceSummary {
  unit: { unit_number: number; title: string } | null
  semester: { id: string; number: number }
  department: { id: string; code: string; name: string }
}

export async function getResourceDetail(id: string): Promise<ResourceDetail | null> {
  if (!isUuid(id)) return null
  const { data, error } = await supabase
    .from('resources')
    .select(
      'id, title, description, resource_type, file_size_bytes, allow_download, published_at, unit_id, units(unit_number, title), subjects!inner(id, code, name, semesters!inner(id, number, regulations!inner(departments!inner(id, code, name))))',
    )
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) fail(error, 'the resource')
  if (!data) return null
  const sem = data.subjects.semesters
  const dept = sem.regulations.departments
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    resource_type: isResourceType(data.resource_type) ? data.resource_type : 'notes',
    file_size_bytes: data.file_size_bytes,
    allow_download: data.allow_download,
    published_at: data.published_at,
    unit_id: data.unit_id,
    subject: { id: data.subjects.id, code: data.subjects.code, name: data.subjects.name },
    unit: data.units ? { unit_number: data.units.unit_number, title: data.units.title } : null,
    semester: { id: sem.id, number: sem.number },
    department: { id: dept.id, code: dept.code, name: dept.name },
  }
}
