import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { z } from 'zod'
import { supabase } from '../lib/supabase'

/**
 * AI practice questions. Generation, quota and caching are enforced by the
 * `generate-questions` Edge Function; this module only calls it and
 * validates the response shape.
 */

export const QUESTION_TYPES = ['2', '13', '16'] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  '2': '2 marks (short answer)',
  '13': '13 marks (descriptive)',
  '16': '16 marks (long answer)',
}
export const MAX_QUESTION_COUNT = 10

const Quota = z.object({
  limit: z.number().int().nonnegative(),
  used: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  resets_at: z.string(),
})
export type Quota = z.infer<typeof Quota>

const Question = z.object({
  id: z.string().uuid(),
  question: z.string(),
  model_answer: z.string(),
  topic: z.string(),
  question_type: z.enum(QUESTION_TYPES),
  difficulty: z.enum(['easy', 'medium', 'hard']),
})
export type PracticeQuestion = z.infer<typeof Question>

const GenerateResponse = z.object({
  questions: z.array(Question),
  cached: z.boolean(),
  quota: Quota.nullable(),
})
export type GenerateResult = z.infer<typeof GenerateResponse>

const QuotaResponse = z.object({ quota: Quota })

export const generateRequestSchema = z.object({
  unitId: z.string().uuid('Choose a unit.'),
  questionType: z.enum(QUESTION_TYPES),
  count: z.number().int().min(1).max(MAX_QUESTION_COUNT),
})
export type GenerateRequest = z.infer<typeof generateRequestSchema>

export type PracticeErrorCode =
  | 'unauthorized'
  | 'account_inactive'
  | 'invalid_request'
  | 'unit_not_found'
  | 'no_topics'
  | 'quota_exceeded'
  | 'generation_failed'
  | 'ai_unavailable'
  | 'network'
  | 'server_error'

const MESSAGES: Record<PracticeErrorCode, string> = {
  unauthorized: 'Your session has expired. Please sign in again.',
  account_inactive: 'Your account is deactivated. Contact an administrator.',
  invalid_request: 'Check the unit, question type and number of questions, then try again.',
  unit_not_found: 'That unit no longer exists. Choose another unit.',
  no_topics: 'This unit has no syllabus topics yet, so questions cannot be generated for it.',
  quota_exceeded: 'You have used all of your AI generations for today.',
  generation_failed: 'We could not generate valid questions this time. Please try again.',
  ai_unavailable: 'The AI service is busy or unavailable right now. Please try again in a minute.',
  network: 'Could not reach the server. Check your connection and try again.',
  server_error: 'Something went wrong. Please try again.',
}

export class PracticeError extends Error {
  readonly code: PracticeErrorCode
  /** Present on quota_exceeded responses. */
  readonly quota: Quota | null
  constructor(code: PracticeErrorCode, quota: Quota | null = null) {
    super(MESSAGES[code])
    this.name = 'PracticeError'
    this.code = code
    this.quota = quota
  }
}

async function invoke(body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke('generate-questions', { body })
  if (!error) return data

  if (error instanceof FunctionsHttpError) {
    let code: PracticeErrorCode = 'server_error'
    let quota: Quota | null = null
    try {
      const payload = (await error.context.json()) as { error?: string; quota?: unknown }
      if (payload.error && payload.error in MESSAGES) code = payload.error as PracticeErrorCode
      const q = Quota.safeParse(payload.quota)
      if (q.success) quota = q.data
    } catch {
      // Keep the generic code when the body is not JSON.
    }
    if (error.context.status === 401) code = 'unauthorized'
    throw new PracticeError(code, quota)
  }
  if (error instanceof FunctionsFetchError) throw new PracticeError('network')
  throw new PracticeError('server_error')
}

/** Remaining daily generations for the signed-in user (from the server). */
export async function getQuota(): Promise<Quota> {
  const parsed = QuotaResponse.safeParse(await invoke({ action: 'quota' }))
  if (!parsed.success) throw new PracticeError('server_error')
  return parsed.data.quota
}

export async function generateQuestions(req: GenerateRequest): Promise<GenerateResult> {
  const valid = generateRequestSchema.parse(req)
  const parsed = GenerateResponse.safeParse(
    await invoke({ unit_id: valid.unitId, question_type: valid.questionType, count: valid.count }),
  )
  if (!parsed.success) throw new PracticeError('server_error')
  return parsed.data
}

// ---------------------------------------------------------------------------
// Reporting a wrong AI answer (content_reports; RLS: own reports only).
// Session 14 adds the full report flow for every content type.
// ---------------------------------------------------------------------------
export const questionReportSchema = z.object({
  details: z.string().trim().max(2000, 'Use at most 2000 characters.'),
})

export async function reportQuestion(questionId: string, details: string): Promise<void> {
  const parsed = questionReportSchema.parse({ details })
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) throw new PracticeError('unauthorized')
  const { error } = await supabase.from('content_reports').insert({
    reporter_id: userData.user.id,
    target_type: 'practice_question',
    practice_question_id: questionId,
    reason: 'wrong_ai_answer',
    details: parsed.details || null,
  })
  if (error) {
    if (/fetch|network/i.test(error.message)) throw new PracticeError('network')
    throw new Error('Could not send your report. Please try again.')
  }
}
