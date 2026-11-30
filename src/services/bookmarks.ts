import type { PostgrestError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { isResourceType, type Paged, type ResourceSummary, type ResourceType } from './browse'
import type { PracticeQuestion } from './practice'

/**
 * The signed-in user's bookmarks. RLS limits every query to the user's own
 * rows ("bookmarks: read/insert/delete own"); the user_id filters below only
 * keep admins' queries to their own bookmarks too.
 */

export type BookmarkTarget = 'subject' | 'resource' | 'practice_question'

const TARGET_COLUMN: Record<BookmarkTarget, 'subject_id' | 'resource_id' | 'practice_question_id'> = {
  subject: 'subject_id',
  resource: 'resource_id',
  practice_question: 'practice_question_id',
}

export class BookmarkError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BookmarkError'
  }
}

function fail(error: PostgrestError, what: string): never {
  if (/fetch|network/i.test(error.message)) {
    throw new BookmarkError('Could not reach the server. Check your connection and try again.')
  }
  throw new BookmarkError(`Could not ${what}. Please try again.`)
}

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new BookmarkError('Please sign in to use bookmarks.')
  return data.user.id
}

function range(page: number, pageSize: number): [number, number] {
  const from = Math.max(0, (page - 1) * pageSize)
  return [from, from + pageSize - 1]
}

export function bookmarkKey(target: BookmarkTarget, id: string): string {
  return `${target}:${id}`
}

/** All bookmark keys for the user (ids only), used to show bookmark state on cards. */
export async function listBookmarkKeys(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('bookmarks')
    .select('target_type, subject_id, resource_id, practice_question_id')
    .eq('user_id', userId)
    .limit(1000)
  if (error) fail(error, 'load your bookmarks')
  const keys = new Set<string>()
  for (const row of data ?? []) {
    const target = row.target_type as BookmarkTarget
    const id = row[TARGET_COLUMN[target]]
    if (id) keys.add(bookmarkKey(target, id))
  }
  return keys
}

export async function addBookmark(target: BookmarkTarget, id: string): Promise<void> {
  const userId = await currentUserId()
  const column = TARGET_COLUMN[target]
  const { error } = await supabase.from('bookmarks').insert({
    user_id: userId,
    target_type: target,
    subject_id: column === 'subject_id' ? id : null,
    resource_id: column === 'resource_id' ? id : null,
    practice_question_id: column === 'practice_question_id' ? id : null,
  })
  // Already bookmarked (e.g. from another tab) is not an error.
  if (error && error.code !== '23505') fail(error, 'save the bookmark')
}

export async function removeBookmark(target: BookmarkTarget, id: string): Promise<void> {
  const userId = await currentUserId()
  const { error } = await supabase
    .from('bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('target_type', target)
    .eq(TARGET_COLUMN[target], id)
  if (error) fail(error, 'remove the bookmark')
}

// ---------------------------------------------------------------------------
// Bookmarks page lists (paginated, minimal columns)
// ---------------------------------------------------------------------------
export interface BookmarkedSubject {
  bookmarkedAt: string
  subject: { id: string; code: string; name: string; semesterNumber: number }
}

export async function listBookmarkedSubjects(page: number, pageSize: number): Promise<Paged<BookmarkedSubject>> {
  const userId = await currentUserId()
  const { data, error, count } = await supabase
    .from('bookmarks')
    .select('created_at, subjects!inner(id, code, name, semesters!inner(number))', { count: 'exact' })
    .eq('user_id', userId)
    .eq('target_type', 'subject')
    .order('created_at', { ascending: false })
    .range(...range(page, pageSize))
  if (error) fail(error, 'load bookmarked subjects')
  return {
    rows: (data ?? []).map((r) => ({
      bookmarkedAt: r.created_at,
      subject: {
        id: r.subjects.id,
        code: r.subjects.code,
        name: r.subjects.name,
        semesterNumber: r.subjects.semesters.number,
      },
    })),
    total: count ?? 0,
  }
}

export async function listBookmarkedResources(
  type: ResourceType,
  page: number,
  pageSize: number,
): Promise<Paged<ResourceSummary>> {
  const userId = await currentUserId()
  const { data, error, count } = await supabase
    .from('bookmarks')
    .select(
      'created_at, resources!inner(id, title, description, resource_type, file_size_bytes, allow_download, published_at, unit_id, deleted_at, subjects!inner(id, code, name))',
      { count: 'exact' },
    )
    .eq('user_id', userId)
    .eq('target_type', 'resource')
    .eq('resources.resource_type', type)
    .is('resources.deleted_at', null)
    .order('created_at', { ascending: false })
    .range(...range(page, pageSize))
  if (error) fail(error, 'load bookmarked resources')
  return {
    rows: (data ?? []).map(({ resources: r }) => ({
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

export interface BookmarkedQuestion {
  question: PracticeQuestion
  unitLabel: string
  subject: { id: string; code: string; name: string }
}

export async function listBookmarkedQuestions(page: number, pageSize: number): Promise<Paged<BookmarkedQuestion>> {
  const userId = await currentUserId()
  const { data, error, count } = await supabase
    .from('bookmarks')
    .select(
      'created_at, practice_questions!inner(id, question, model_answer, topic, question_type, difficulty, units!inner(unit_number, title, subjects!inner(id, code, name)))',
      { count: 'exact' },
    )
    .eq('user_id', userId)
    .eq('target_type', 'practice_question')
    .order('created_at', { ascending: false })
    .range(...range(page, pageSize))
  if (error) fail(error, 'load bookmarked questions')
  const rows: BookmarkedQuestion[] = []
  for (const { practice_questions: q } of data ?? []) {
    if (
      (q.question_type !== '2' && q.question_type !== '13' && q.question_type !== '16') ||
      (q.difficulty !== 'easy' && q.difficulty !== 'medium' && q.difficulty !== 'hard')
    ) {
      continue
    }
    rows.push({
      question: {
        id: q.id,
        question: q.question,
        model_answer: q.model_answer,
        topic: q.topic,
        question_type: q.question_type,
        difficulty: q.difficulty,
      },
      unitLabel: `Unit ${q.units.unit_number}: ${q.units.title}`,
      subject: { id: q.units.subjects.id, code: q.units.subjects.code, name: q.units.subjects.name },
    })
  }
  return { rows, total: count ?? 0 }
}
