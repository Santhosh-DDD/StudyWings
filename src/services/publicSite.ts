import { z } from 'zod'
import { supabase } from '../lib/supabase'
import { ServiceError } from './academic'

export interface SearchResult {
  kind: 'subject' | 'topic'
  subject_id: string
  subject_code: string
  subject_name: string
  unit_id: string | null
  unit_number: number | null
  topic_title: string | null
  semester_number: number
  regulation_code: string
  department_code: string
}

export interface PopularSubject {
  subject_id: string
  subject_code: string
  subject_name: string
  department_code: string
  viewer_count: number
}

export const MIN_SEARCH_LENGTH = 2

/** Catalog search (subjects + unit topics). Server trims, escapes and caps results. */
export async function searchCatalog(q: string, limit = 8): Promise<SearchResult[]> {
  const query = q.trim().slice(0, 100)
  if (query.length < MIN_SEARCH_LENGTH) return []
  const { data, error } = await supabase.rpc('search_catalog', { q: query, max_results: limit })
  if (error) throw new ServiceError('Search is unavailable right now. Please try again.')
  return (data ?? []).map((r) => ({
    kind: r.kind === 'topic' ? 'topic' : 'subject',
    subject_id: r.subject_id,
    subject_code: r.subject_code,
    subject_name: r.subject_name,
    unit_id: r.unit_id,
    unit_number: r.unit_number,
    topic_title: r.topic_title,
    semester_number: r.semester_number,
    regulation_code: r.regulation_code,
    department_code: r.department_code,
  }))
}

/** Subjects ranked by real recent views (distinct viewers). Empty when there is no activity. */
export async function popularSubjects(limit = 6): Promise<PopularSubject[]> {
  const { data, error } = await supabase.rpc('popular_subjects', { max_results: limit })
  if (error) throw new ServiceError('Could not load popular subjects.')
  return data ?? []
}

export const contactSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(120, 'Use at most 120 characters.'),
  email: z.string().trim().pipe(z.email('Enter a valid email address.')),
  subject: z.string().trim().min(3, 'Enter a subject (at least 3 characters).').max(150, 'Use at most 150 characters.'),
  message: z.string().trim().min(10, 'Write at least 10 characters.').max(5000, 'Use at most 5000 characters.'),
})
export type ContactValues = z.input<typeof contactSchema>

export async function sendContactMessage(values: ContactValues): Promise<void> {
  const v = contactSchema.parse(values)
  // No .select(): visitors may insert but not read messages back.
  const { error } = await supabase.from('contact_messages').insert(v)
  if (!error) return
  if (error.hint === 'rate_limited') {
    throw new ServiceError('You have sent several messages recently. Please wait an hour before sending another.')
  }
  if (error.hint === 'rate_limited_global') {
    throw new ServiceError('The contact form is busy right now. Please try again later.')
  }
  if (error.code === '23514') throw new ServiceError('Some details are invalid. Check the form and try again.')
  if (/fetch|network/i.test(error.message)) throw new ServiceError('Could not reach the server. Check your connection and try again.')
  throw new ServiceError('Your message could not be sent. Please try again.')
}
