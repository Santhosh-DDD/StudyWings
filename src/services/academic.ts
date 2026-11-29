import type { PostgrestError } from '@supabase/supabase-js'
import type { z } from 'zod'
import {
  departmentSchema,
  regulationSchema,
  semesterSchema,
  subjectSchema,
  topicTitleSchema,
  unitSchema,
  type DepartmentInput,
  type RegulationInput,
  type SemesterInput,
  type SubjectInput,
  type UnitInput,
} from '../lib/academicSchemas'
import { supabase } from '../lib/supabase'

// ---------------------------------------------------------------------------
// Types (only the columns the admin UI needs)
// ---------------------------------------------------------------------------
export interface Department {
  id: string
  code: string
  name: string
  description: string | null
}
export interface Regulation {
  id: string
  department_id: string
  code: string
  name: string | null
  effective_year: number | null
}
export interface Semester {
  id: string
  regulation_id: string
  number: number
}
export interface Subject {
  id: string
  semester_id: string
  code: string
  name: string
  credits: number | null
  description: string | null
}
export interface Unit {
  id: string
  subject_id: string
  unit_number: number
  title: string
}
export interface UnitTopic {
  id: string
  unit_id: string
  position: number
  title: string
}

export interface ListParams {
  page: number
  pageSize: number
  search?: string
}
export interface ListResult<T> {
  rows: T[]
  total: number
}

const COLUMNS = {
  departments: 'id, code, name, description',
  regulations: 'id, department_id, code, name, effective_year',
  semesters: 'id, regulation_id, number',
  subjects: 'id, semester_id, code, name, credits, description',
  units: 'id, subject_id, unit_number, title',
  unit_topics: 'id, unit_id, position, title',
} as const

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
export class ServiceError extends Error {
  readonly field?: string
  readonly code?: string
  constructor(message: string, options: { field?: string; code?: string } = {}) {
    super(message)
    this.name = 'ServiceError'
    this.field = options.field
    this.code = options.code
  }
}

/** Unique constraint -> form field + label. */
const UNIQUE_FIELDS: Record<string, { field: string; label: string }> = {
  departments_code_key: { field: 'code', label: 'code' },
  departments_name_key: { field: 'name', label: 'name' },
  regulations_dept_code_key: { field: 'code', label: 'code in this department' },
  semesters_regulation_number_key: { field: 'number', label: 'number in this regulation' },
  subjects_semester_code_key: { field: 'code', label: 'code in this semester' },
  units_subject_number_key: { field: 'unit_number', label: 'number in this subject' },
  unit_topics_unit_position_key: { field: 'position', label: 'position' },
}

const CHILD_LABELS: Record<string, string> = {
  regulations: 'regulations',
  semesters: 'semesters',
  subjects: 'subjects',
  units: 'units',
  unit_topics: 'topics',
  resources: 'published resources',
  resource_submissions: 'contributor submissions',
}

function toServiceError(error: PostgrestError, entity: string): ServiceError {
  const text = `${error.message} ${error.details ?? ''}`
  switch (error.code) {
    case '23505': {
      const constraint = /unique constraint "([^"]+)"/.exec(text)?.[1] ?? ''
      const info = UNIQUE_FIELDS[constraint]
      return new ServiceError(
        info ? `A ${entity} with this ${info.label} already exists.` : `This ${entity} already exists.`,
        { field: info?.field, code: error.code },
      )
    }
    case '23503': {
      const tables = [...text.matchAll(/on table "([^"]+)"/g)].map((m) => m[1])
      const child = tables[tables.length - 1]
      if (/insert or update/.test(text)) {
        return new ServiceError('The selected parent record no longer exists. Refresh and try again.', {
          code: error.code,
        })
      }
      return new ServiceError(
        `This ${entity} still has linked ${CHILD_LABELS[child] ?? 'records'}. Remove or move them first.`,
        { code: error.code },
      )
    }
    case '42501':
      return new ServiceError('You do not have permission to do this.', { code: error.code })
    case '23514':
    case '22P02':
    case '22023':
      return new ServiceError('Some values are invalid. Check the form and try again.', { code: error.code })
    default:
      if (/fetch|network/i.test(error.message)) {
        return new ServiceError('Could not reach the server. Check your connection and try again.')
      }
      return new ServiceError(`Could not save the ${entity}. Please try again.`, { code: error.code })
  }
}

function notPermitted(entity: string) {
  return new ServiceError(`This ${entity} was not found or you do not have permission to change it.`, {
    code: 'not_found_or_forbidden',
  })
}

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const res = schema.safeParse(input)
  if (!res.success) {
    const issue = res.error.issues[0]
    throw new ServiceError(issue?.message ?? 'Invalid input.', { field: String(issue?.path[0] ?? '') })
  }
  return res.data
}

/** Strip characters that would break PostgREST filter syntax. */
function cleanSearch(search?: string): string {
  return (search ?? '').replace(/[,()*%\\:"']/g, ' ').trim().slice(0, 100)
}

function range(page: number, pageSize: number): [number, number] {
  const from = Math.max(0, (page - 1) * pageSize)
  return [from, from + pageSize - 1]
}

async function run<T>(promise: PromiseLike<{ data: T | null; error: PostgrestError | null }>, entity: string) {
  const { data, error } = await promise
  if (error) throw toServiceError(error, entity)
  return data
}

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------
export async function listDepartments({ page, pageSize, search }: ListParams): Promise<ListResult<Department>> {
  let q = supabase.from('departments').select(COLUMNS.departments, { count: 'exact' }).order('name')
  const s = cleanSearch(search)
  if (s) q = q.or(`name.ilike.%${s}%,code.ilike.%${s}%`)
  const { data, error, count } = await q.range(...range(page, pageSize))
  if (error) throw toServiceError(error, 'department')
  return { rows: data ?? [], total: count ?? 0 }
}

/** For selectors. Capped to keep responses small. */
export async function departmentOptions(): Promise<Pick<Department, 'id' | 'code' | 'name'>[]> {
  return (await run(supabase.from('departments').select('id, code, name').order('name').limit(500), 'department')) ?? []
}

export async function createDepartment(input: unknown): Promise<Department> {
  const v: DepartmentInput = parse(departmentSchema, input)
  return (await run(supabase.from('departments').insert(v).select(COLUMNS.departments).single(), 'department'))!
}

export async function updateDepartment(id: string, input: unknown): Promise<Department> {
  const v = parse(departmentSchema, input)
  const data = await run(
    supabase.from('departments').update(v).eq('id', id).select(COLUMNS.departments).maybeSingle(),
    'department',
  )
  if (!data) throw notPermitted('department')
  return data
}

export async function deleteDepartment(id: string): Promise<void> {
  const data = await run(supabase.from('departments').delete().eq('id', id).select('id'), 'department')
  if (!data?.length) throw notPermitted('department')
}

// ---------------------------------------------------------------------------
// Regulations
// ---------------------------------------------------------------------------
export async function listRegulations(
  departmentId: string,
  { page, pageSize, search }: ListParams,
): Promise<ListResult<Regulation>> {
  let q = supabase
    .from('regulations')
    .select(COLUMNS.regulations, { count: 'exact' })
    .eq('department_id', departmentId)
    .order('effective_year', { ascending: false, nullsFirst: false })
    .order('code')
  const s = cleanSearch(search)
  if (s) q = q.or(`code.ilike.%${s}%,name.ilike.%${s}%`)
  const { data, error, count } = await q.range(...range(page, pageSize))
  if (error) throw toServiceError(error, 'regulation')
  return { rows: data ?? [], total: count ?? 0 }
}

export async function regulationOptions(departmentId: string) {
  return (
    (await run(
      supabase
        .from('regulations')
        .select('id, code, name')
        .eq('department_id', departmentId)
        .order('code')
        .limit(200),
      'regulation',
    )) ?? []
  )
}

export async function createRegulation(input: unknown): Promise<Regulation> {
  const v: RegulationInput = parse(regulationSchema, input)
  return (await run(supabase.from('regulations').insert(v).select(COLUMNS.regulations).single(), 'regulation'))!
}

export async function updateRegulation(id: string, input: unknown): Promise<Regulation> {
  const v = parse(regulationSchema, input)
  const data = await run(
    supabase.from('regulations').update(v).eq('id', id).select(COLUMNS.regulations).maybeSingle(),
    'regulation',
  )
  if (!data) throw notPermitted('regulation')
  return data
}

export async function deleteRegulation(id: string): Promise<void> {
  const data = await run(supabase.from('regulations').delete().eq('id', id).select('id'), 'regulation')
  if (!data?.length) throw notPermitted('regulation')
}

// ---------------------------------------------------------------------------
// Semesters
// ---------------------------------------------------------------------------
export async function listSemesters(regulationId: string, { page, pageSize }: ListParams): Promise<ListResult<Semester>> {
  const { data, error, count } = await supabase
    .from('semesters')
    .select(COLUMNS.semesters, { count: 'exact' })
    .eq('regulation_id', regulationId)
    .order('number')
    .range(...range(page, pageSize))
  if (error) throw toServiceError(error, 'semester')
  return { rows: data ?? [], total: count ?? 0 }
}

export async function semesterOptions(regulationId: string) {
  return (
    (await run(
      supabase.from('semesters').select('id, number').eq('regulation_id', regulationId).order('number'),
      'semester',
    )) ?? []
  )
}

export async function createSemester(input: unknown): Promise<Semester> {
  const v: SemesterInput = parse(semesterSchema, input)
  return (await run(supabase.from('semesters').insert(v).select(COLUMNS.semesters).single(), 'semester'))!
}

export async function updateSemester(id: string, input: unknown): Promise<Semester> {
  const v = parse(semesterSchema, input)
  const data = await run(
    supabase.from('semesters').update(v).eq('id', id).select(COLUMNS.semesters).maybeSingle(),
    'semester',
  )
  if (!data) throw notPermitted('semester')
  return data
}

export async function deleteSemester(id: string): Promise<void> {
  const data = await run(supabase.from('semesters').delete().eq('id', id).select('id'), 'semester')
  if (!data?.length) throw notPermitted('semester')
}

// ---------------------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------------------
export async function listSubjects(
  semesterId: string,
  { page, pageSize, search }: ListParams,
): Promise<ListResult<Subject>> {
  let q = supabase
    .from('subjects')
    .select(COLUMNS.subjects, { count: 'exact' })
    .eq('semester_id', semesterId)
    .order('code')
  const s = cleanSearch(search)
  if (s) q = q.or(`code.ilike.%${s}%,name.ilike.%${s}%`)
  const { data, error, count } = await q.range(...range(page, pageSize))
  if (error) throw toServiceError(error, 'subject')
  return { rows: data ?? [], total: count ?? 0 }
}

export async function subjectOptions(semesterId: string) {
  return (
    (await run(
      supabase.from('subjects').select('id, code, name').eq('semester_id', semesterId).order('code').limit(200),
      'subject',
    )) ?? []
  )
}

export async function createSubject(input: unknown): Promise<Subject> {
  const v: SubjectInput = parse(subjectSchema, input)
  return (await run(supabase.from('subjects').insert(v).select(COLUMNS.subjects).single(), 'subject'))!
}

export async function updateSubject(id: string, input: unknown): Promise<Subject> {
  const v = parse(subjectSchema, input)
  const data = await run(
    supabase.from('subjects').update(v).eq('id', id).select(COLUMNS.subjects).maybeSingle(),
    'subject',
  )
  if (!data) throw notPermitted('subject')
  return data
}

export async function deleteSubject(id: string): Promise<void> {
  const data = await run(supabase.from('subjects').delete().eq('id', id).select('id'), 'subject')
  if (!data?.length) throw notPermitted('subject')
}

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------
export async function listUnits(subjectId: string, { page, pageSize, search }: ListParams): Promise<ListResult<Unit>> {
  let q = supabase
    .from('units')
    .select(COLUMNS.units, { count: 'exact' })
    .eq('subject_id', subjectId)
    .order('unit_number')
  const s = cleanSearch(search)
  if (s) q = q.ilike('title', `%${s}%`)
  const { data, error, count } = await q.range(...range(page, pageSize))
  if (error) throw toServiceError(error, 'unit')
  return { rows: data ?? [], total: count ?? 0 }
}

export async function unitOptions(subjectId: string) {
  return (
    (await run(
      supabase.from('units').select('id, unit_number, title').eq('subject_id', subjectId).order('unit_number').limit(20),
      'unit',
    )) ?? []
  )
}

export async function createUnit(input: unknown): Promise<Unit> {
  const v: UnitInput = parse(unitSchema, input)
  return (await run(supabase.from('units').insert(v).select(COLUMNS.units).single(), 'unit'))!
}

export async function updateUnit(id: string, input: unknown): Promise<Unit> {
  const v = parse(unitSchema, input)
  const data = await run(supabase.from('units').update(v).eq('id', id).select(COLUMNS.units).maybeSingle(), 'unit')
  if (!data) throw notPermitted('unit')
  return data
}

export async function deleteUnit(id: string): Promise<void> {
  const data = await run(supabase.from('units').delete().eq('id', id).select('id'), 'unit')
  if (!data?.length) throw notPermitted('unit')
}

// ---------------------------------------------------------------------------
// Unit topics (ordered)
// ---------------------------------------------------------------------------
export const MAX_TOPICS_PER_UNIT = 100

export async function listTopics(unitId: string): Promise<UnitTopic[]> {
  return (
    (await run(
      supabase
        .from('unit_topics')
        .select(COLUMNS.unit_topics)
        .eq('unit_id', unitId)
        .order('position')
        .limit(MAX_TOPICS_PER_UNIT),
      'topic',
    )) ?? []
  )
}

export async function createTopic(unitId: string, title: unknown, position: number): Promise<UnitTopic> {
  const t = parse(topicTitleSchema, title)
  return (await run(
    supabase.from('unit_topics').insert({ unit_id: unitId, title: t, position }).select(COLUMNS.unit_topics).single(),
    'topic',
  ))!
}

export async function updateTopic(id: string, title: unknown): Promise<UnitTopic> {
  const t = parse(topicTitleSchema, title)
  const data = await run(
    supabase.from('unit_topics').update({ title: t }).eq('id', id).select(COLUMNS.unit_topics).maybeSingle(),
    'topic',
  )
  if (!data) throw notPermitted('topic')
  return data
}

export async function deleteTopic(id: string): Promise<void> {
  const data = await run(supabase.from('unit_topics').delete().eq('id', id).select('id'), 'topic')
  if (!data?.length) throw notPermitted('topic')
}

/** Atomic, admin-only reorder (database function). */
export async function reorderTopics(unitId: string, orderedIds: string[]): Promise<void> {
  const { error } = await supabase.rpc('reorder_unit_topics', { p_unit_id: unitId, p_ordered_ids: orderedIds })
  if (error) {
    if (error.code === '22023') throw new ServiceError('The topic list changed. Refresh and try again.')
    throw toServiceError(error, 'topic')
  }
}
