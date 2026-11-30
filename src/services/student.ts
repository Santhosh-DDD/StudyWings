import { z } from 'zod'
import { supabase } from '../lib/supabase'
import { isResourceType, type ResourceType } from './browse'

/**
 * Signed-in student data: recently viewed resources and own profile edits.
 * Ownership is enforced by RLS (recently_viewed / profiles "own" policies);
 * the user id filter below only narrows admin queries to their own rows.
 */

export class StudentServiceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StudentServiceError'
  }
}

function fail(message: string, what: string): never {
  if (/fetch|network/i.test(message)) {
    throw new StudentServiceError('Could not reach the server. Check your connection and try again.')
  }
  throw new StudentServiceError(`Could not ${what}. Please try again.`)
}

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new StudentServiceError('Your session has expired. Please sign in again.')
  return data.user.id
}

export interface RecentlyViewedItem {
  viewedAt: string
  resource: {
    id: string
    title: string
    resource_type: ResourceType
    subject: { id: string; code: string; name: string }
  }
}

/** Latest views of published, non-deleted resources (the server keeps the latest 20). */
export async function listRecentlyViewed(limit = 8): Promise<RecentlyViewedItem[]> {
  const userId = await currentUserId()
  const { data, error } = await supabase
    .from('recently_viewed')
    .select('viewed_at, resources(id, title, resource_type, deleted_at, subjects(id, code, name))')
    .eq('user_id', userId)
    .order('viewed_at', { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 20))
  if (error) fail(error.message, 'load your recently viewed resources')

  const items: RecentlyViewedItem[] = []
  for (const row of data ?? []) {
    const r = row.resources
    // Deleted resources are hidden by RLS for students; admins can still see them.
    if (!r || r.deleted_at || !r.subjects) continue
    items.push({
      viewedAt: row.viewed_at,
      resource: {
        id: r.id,
        title: r.title,
        resource_type: isResourceType(r.resource_type) ? r.resource_type : 'notes',
        subject: { id: r.subjects.id, code: r.subjects.code, name: r.subjects.name },
      },
    })
  }
  return items
}

/** Clears the user's own viewing history (RLS: delete own rows only). */
export async function clearRecentlyViewed(): Promise<void> {
  const userId = await currentUserId()
  const { error } = await supabase.from('recently_viewed').delete().eq('user_id', userId)
  if (error) fail(error.message, 'clear your history')
}

export const profileNameSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120, 'Use at most 120 characters.'),
})

/** Users may change only their own full_name (column grant + RLS). */
export async function updateMyName(fullName: string): Promise<void> {
  const parsed = profileNameSchema.parse({ fullName })
  const userId = await currentUserId()
  const { data, error } = await supabase
    .from('profiles')
    .update({ full_name: parsed.fullName })
    .eq('id', userId)
    .select('id')
  if (error) fail(error.message, 'update your name')
  if (!data || data.length === 0) throw new StudentServiceError('Your profile could not be updated.')
}

export interface AccountDetails {
  memberSince: string
}

export async function getAccountDetails(): Promise<AccountDetails> {
  const userId = await currentUserId()
  const { data, error } = await supabase.from('profiles').select('created_at').eq('id', userId).single()
  if (error) fail(error.message, 'load your account details')
  return { memberSince: data.created_at }
}
