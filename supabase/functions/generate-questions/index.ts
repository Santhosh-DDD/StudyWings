// StudyWings — generate-questions Edge Function
// Generates exam-style practice questions for one unit, strictly from that
// unit's unit_topics rows (never from general knowledge).
//  * Requires a signed-in, active user (JWT verified with auth.getUser()).
//  * Input validated with zod. Daily quota enforced atomically in Postgres
//    (consume_ai_quota / refund_ai_quota, service role only).
//  * Results cached by unit, type, count, topic-set hash, prompt version and model.
//  * Model output is parsed and validated with zod before it is saved or returned.
//  * Provider key and model name come from Edge Function secrets.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

const PROMPT_VERSION = 'v1'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const ANTHROPIC_VERSION = '2026-10-21'
const MAX_TOKENS = 24000
const ATTEMPT_TIMEOUT_MS = 100_000
/** Do not start a retry unless this much of the function's time budget is left. */
const MIN_RETRY_BUDGET_MS = 60_000
const FUNCTION_BUDGET_MS = 140_000

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const QUESTION_TYPES = ['2', '13', '16'] as const
type QuestionType = (typeof QUESTION_TYPES)[number]

const GenerateBody = z
  .object({
    unit_id: z.string().uuid(),
    question_type: z.enum(QUESTION_TYPES),
    count: z.number().int().min(1).max(10),
  })
  .strict()
const QuotaBody = z.object({ action: z.literal('quota') }).strict()

const TYPE_GUIDANCE: Record<QuestionType, string> = {
  '2': '2-mark short-answer questions. Model answers: 2–4 sentences covering the key definition or point.',
  '13':
    '13-mark descriptive questions. Model answers: a structured explanation of roughly 400–600 words with headings or numbered points, and a diagram description or example where it helps.',
  '16':
    '16-mark long-answer questions. Model answers: a thorough, well-structured answer of roughly 600–900 words with an introduction, numbered sections, examples or derivations where relevant, and a short conclusion.',
}

interface Topic {
  id: string
  position: number
  title: string
}

interface UnitContext {
  id: string
  unit_number: number
  title: string
  subject: { code: string; name: string }
  topics: Topic[]
}

type GeneratedQuestion = {
  question: string
  model_answer: string
  topic: string
  question_type: QuestionType
  difficulty: 'easy' | 'medium' | 'hard'
}

type ApiQuestion = GeneratedQuestion & { id: string }

class ProviderError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly httpStatus: number,
  ) {
    super(code)
  }
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function nextUtcMidnight(): string {
  const d = new Date()
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString()
}

function quotaPayload(used: number, limit: number) {
  return { limit, used, remaining: Math.max(0, limit - used), resets_at: nextUtcMidnight() }
}

// ---------------------------------------------------------------------------
// Model output validation
// ---------------------------------------------------------------------------
function outputSchema(topics: string[], type: QuestionType, count: number) {
  const topicSet = new Set(topics)
  const item = z
    .object({
      question: z.string().trim().min(5).max(4000),
      model_answer: z.string().trim().min(1).max(20000),
      topic: z
        .string()
        .trim()
        .refine((t) => topicSet.has(t), 'topic must be one of the supplied unit topics'),
      question_type: z.literal(type),
      difficulty: z.enum(['easy', 'medium', 'hard']),
    })
    .strip()
  return z.array(item).length(count)
}

/** JSON schema sent as output_config.format (structured outputs). */
function jsonSchemaFor(topics: string[], type: QuestionType) {
  return {
    type: 'object',
    additionalProperties: false,
    required: ['questions'],
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['question', 'model_answer', 'topic', 'question_type', 'difficulty'],
          properties: {
            question: { type: 'string' },
            model_answer: { type: 'string' },
            topic: { type: 'string', enum: [...new Set(topics)] },
            question_type: { type: 'string', enum: [type] },
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          },
        },
      },
    },
  }
}

function stripCodeFences(text: string): string {
  const t = text.trim()
  const fenced = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1] : t
}

/** Accepts either a bare JSON array or { "questions": [...] }. */
function parseQuestions(
  text: string,
  schema: ReturnType<typeof outputSchema>,
): GeneratedQuestion[] | null {
  let raw: unknown
  try {
    raw = JSON.parse(stripCodeFences(text))
  } catch {
    return null
  }
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { questions?: unknown }).questions)
      ? (raw as { questions: unknown[] }).questions
      : null
  if (!list) return null
  const parsed = schema.safeParse(list)
  return parsed.success ? (parsed.data as GeneratedQuestion[]) : null
}

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------
const SYSTEM_PROMPT = `You write exam practice questions for engineering university students.

Rules:
- Base every question only on the unit topics you are given. Do not add material from other units or subjects.
- Each question's "topic" must be copied exactly from the supplied topic list.
- Spread the questions across different topics when there are enough questions; avoid duplicates.
- Model answers must be accurate, exam-ready and written in clear academic English.
- Mix difficulties sensibly (easy, medium, hard).
- Respond only with the requested JSON.`

function userPrompt(unit: UnitContext, type: QuestionType, count: number): string {
  const topicLines = unit.topics.map((t) => `- ${t.title}`).join('\n')
  return `Subject: ${unit.subject.code} — ${unit.subject.name}
Unit ${unit.unit_number}: ${unit.title}

Unit topics (the only allowed topics):
${topicLines}

Write exactly ${count} ${TYPE_GUIDANCE[type]}
Set "question_type" to "${type}" for every question.
Return JSON: {"questions": [{"question", "model_answer", "topic", "question_type", "difficulty"}]}.`
}

// ---------------------------------------------------------------------------
// Anthropic Messages API (raw fetch)
// ---------------------------------------------------------------------------
interface ProviderResult {
  text: string
  stopReason: string | null
  inputTokens: number
  outputTokens: number
}

async function callAnthropic(
  apiKey: string,
  model: string,
  unit: UnitContext,
  type: QuestionType,
  count: number,
  timeoutMs: number,
): Promise<ProviderResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const topics = unit.topics.map((t) => t.title)

  let res: Response
  try {
    res = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        output_config: {
          effort: 'medium',
          format: { type: 'json_schema', schema: jsonSchemaFor(topics, type) },
        },
        messages: [{ role: 'user', content: userPrompt(unit, type, count) }],
      }),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ProviderError('provider_timeout', true, 504)
    }
    throw new ProviderError('provider_unreachable', true, 503)
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    // Read (and discard) the body; never forward provider details to the client.
    const detail = await res.text().catch(() => '')
    console.error('generate-questions: provider status', res.status, detail.slice(0, 300))
    if (res.status === 429) throw new ProviderError('provider_rate_limited', false, 503)
    if (res.status === 529 || res.status >= 500) throw new ProviderError('provider_overloaded', true, 503)
    if (res.status === 401 || res.status === 403) throw new ProviderError('provider_auth', false, 503)
    throw new ProviderError(`provider_${res.status}`, false, 502)
  }

  let data: {
    content?: { type: string; text?: string }[]
    stop_reason?: string | null
    usage?: { input_tokens?: number; output_tokens?: number }
  }
  try {
    data = await res.json()
  } catch {
    throw new ProviderError('provider_malformed', true, 502)
  }

  const text = (data.content ?? [])
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('')

  return {
    text,
    stopReason: data.stop_reason ?? null,
    inputTokens: data.usage?.input_tokens ?? 0,
    outputTokens: data.usage?.output_tokens ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Data helpers
// ---------------------------------------------------------------------------
async function loadUnit(userClient: SupabaseClient, unitId: string): Promise<UnitContext | null> {
  const { data, error } = await userClient
    .from('units')
    .select('id, unit_number, title, subjects!inner(code, name), unit_topics(id, position, title)')
    .eq('id', unitId)
    .maybeSingle()
  if (error) throw new Error('unit_lookup_failed')
  if (!data) return null
  const subject = data.subjects as unknown as { code: string; name: string }
  const topics = ((data.unit_topics ?? []) as Topic[])
    .map((t) => ({ id: t.id, position: t.position, title: t.title.trim() }))
    .filter((t) => t.title.length > 0)
    .sort((a, b) => a.position - b.position)
  return { id: data.id, unit_number: data.unit_number, title: data.title, subject, topics }
}

interface UsageLog {
  user_id: string
  unit_id?: string | null
  question_type?: QuestionType | null
  question_count?: number | null
  cache_hit?: boolean
  status: 'success' | 'cache_hit' | 'invalid_output' | 'provider_error' | 'quota_exceeded' | 'rejected'
  model?: string | null
  input_tokens?: number | null
  output_tokens?: number | null
  latency_ms?: number | null
  error_code?: string | null
}

async function logUsage(admin: SupabaseClient, entry: UsageLog) {
  const { error } = await admin.from('ai_usage_logs').insert(entry)
  if (error) console.error('generate-questions: usage log failed', error.code)
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  const startedAt = Date.now()
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error('generate-questions: missing Supabase environment variables')
    return json({ error: 'server_misconfigured' }, 500)
  }

  // 1. Authenticate
  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401)
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await userClient.auth.getUser()
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401)
  const userId = userData.user.id

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // 2. Permitted user: an active profile (any role)
  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('is_active')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) return json({ error: 'server_error' }, 500)
  if (!profile?.is_active) return json({ error: 'account_inactive' }, 403)

  // 3. Validate input
  let rawBody: unknown
  try {
    rawBody = await req.json()
  } catch {
    return json({ error: 'invalid_request', message: 'Request body must be JSON.' }, 400)
  }

  // Quota status only (no generation).
  if (QuotaBody.safeParse(rawBody).success) {
    const { data, error } = await admin.rpc('get_ai_quota', { p_user_id: userId }).single()
    if (error || !data) return json({ error: 'server_error' }, 500)
    const q = data as { used: number; daily_limit: number }
    return json({ quota: quotaPayload(q.used, q.daily_limit) })
  }

  const parsedBody = GenerateBody.safeParse(rawBody)
  if (!parsedBody.success) {
    return json(
      {
        error: 'invalid_request',
        message: 'Expected { unit_id: uuid, question_type: "2" | "13" | "16", count: 1–10 }.',
      },
      400,
    )
  }
  const { unit_id: unitId, question_type: questionType, count } = parsedBody.data
  const baseLog = { user_id: userId, unit_id: unitId, question_type: questionType, question_count: count }

  // 4. Load the unit and its topics (RLS applies)
  let unit: UnitContext | null
  try {
    unit = await loadUnit(userClient, unitId)
  } catch {
    return json({ error: 'server_error' }, 500)
  }
  if (!unit) {
    await logUsage(admin, { ...baseLog, unit_id: null, status: 'rejected', error_code: 'unit_not_found' })
    return json({ error: 'unit_not_found', message: 'That unit does not exist.' }, 404)
  }
  if (unit.topics.length === 0) {
    await logUsage(admin, { ...baseLog, status: 'rejected', error_code: 'no_topics' })
    return json(
      {
        error: 'no_topics',
        message: 'This unit has no syllabus topics yet, so practice questions cannot be generated.',
      },
      400,
    )
  }

  // 5. Provider configuration
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  const model = Deno.env.get('ANTHROPIC_MODEL')?.trim()
  if (!apiKey || !model) {
    console.error('generate-questions: ANTHROPIC_API_KEY or ANTHROPIC_MODEL is not set')
    return json({ error: 'ai_unavailable', message: 'AI practice is not configured yet.' }, 503)
  }

  // 6. Cache lookup (does not use quota)
  const topicSetHash = await sha256(
    JSON.stringify({
      subject: unit.subject,
      unit: { number: unit.unit_number, title: unit.title },
      topics: unit.topics.map((t) => [t.id, t.position, t.title]),
    }),
  )
  const cacheKey = await sha256(
    [unitId, questionType, count, topicSetHash, PROMPT_VERSION, model].join('|'),
  )

  const { data: cacheRow, error: cacheError } = await admin
    .from('practice_generation_cache')
    .select('id')
    .eq('cache_key', cacheKey)
    .maybeSingle()
  if (cacheError) return json({ error: 'server_error' }, 500)

  if (cacheRow) {
    const { data: cachedQuestions, error: cachedError } = await admin
      .from('practice_questions')
      .select('id, question, model_answer, topic, question_type, difficulty')
      .eq('cache_id', cacheRow.id)
      .order('created_at', { ascending: false })
      .limit(count)
    if (cachedError) return json({ error: 'server_error' }, 500)
    if (cachedQuestions && cachedQuestions.length === count) {
      const { data: q } = await admin.rpc('get_ai_quota', { p_user_id: userId }).single()
      const quota = q as { used: number; daily_limit: number } | null
      await logUsage(admin, {
        ...baseLog,
        cache_hit: true,
        status: 'cache_hit',
        model,
        latency_ms: Date.now() - startedAt,
      })
      return json({
        questions: (cachedQuestions as ApiQuestion[]).reverse(),
        cached: true,
        quota: quota ? quotaPayload(quota.used, quota.daily_limit) : null,
      })
    }
  }

  // 7. Reserve quota atomically
  const { data: reservation, error: quotaError } = await admin
    .rpc('consume_ai_quota', { p_user_id: userId })
    .single()
  if (quotaError || !reservation) return json({ error: 'server_error' }, 500)
  const r = reservation as { allowed: boolean; used: number; daily_limit: number }
  if (!r.allowed) {
    await logUsage(admin, { ...baseLog, status: 'quota_exceeded', model })
    return json(
      {
        error: 'quota_exceeded',
        message: `You have used all ${r.daily_limit} AI generations for today.`,
        quota: quotaPayload(r.used, r.daily_limit),
      },
      429,
    )
  }

  const refund = async () => {
    const { error } = await admin.rpc('refund_ai_quota', { p_user_id: userId })
    if (error) console.error('generate-questions: refund failed', error.code)
  }

  // 8. Generate, validate, retry once on invalid output or transient errors
  const schema = outputSchema(
    unit.topics.map((t) => t.title),
    questionType,
    count,
  )
  let inputTokens = 0
  let outputTokens = 0
  let questions: GeneratedQuestion[] | null = null
  let lastError: { code: string; status: number; kind: 'invalid_output' | 'provider_error' } = {
    code: 'invalid_output',
    status: 502,
    kind: 'invalid_output',
  }

  for (let attempt = 1; attempt <= 2 && !questions; attempt++) {
    const remainingBudget = FUNCTION_BUDGET_MS - (Date.now() - startedAt)
    if (attempt > 1 && remainingBudget < MIN_RETRY_BUDGET_MS) break
    try {
      const result = await callAnthropic(
        apiKey,
        model,
        unit,
        questionType,
        count,
        Math.min(ATTEMPT_TIMEOUT_MS, remainingBudget - 5_000),
      )
      inputTokens += result.inputTokens
      outputTokens += result.outputTokens
      if (result.stopReason === 'refusal') {
        lastError = { code: 'refusal', status: 502, kind: 'provider_error' }
        break
      }
      questions = result.stopReason === 'max_tokens' ? null : parseQuestions(result.text, schema)
      if (!questions) {
        lastError = {
          code: result.stopReason === 'max_tokens' ? 'max_tokens' : 'invalid_output',
          status: 502,
          kind: 'invalid_output',
        }
      }
    } catch (err) {
      if (err instanceof ProviderError) {
        lastError = { code: err.code, status: err.httpStatus, kind: 'provider_error' }
        if (!err.retryable) break
      } else {
        console.error('generate-questions: unexpected error', err instanceof Error ? err.message : 'unknown')
        lastError = { code: 'unexpected', status: 502, kind: 'provider_error' }
        break
      }
    }
  }

  if (!questions) {
    await refund()
    await logUsage(admin, {
      ...baseLog,
      status: lastError.kind,
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      latency_ms: Date.now() - startedAt,
      error_code: lastError.code,
    })
    const busy = lastError.status === 503 || lastError.status === 504
    return json(
      {
        error: busy ? 'ai_unavailable' : 'generation_failed',
        message: busy
          ? 'The AI service is busy right now. Please try again in a minute.'
          : 'We could not generate valid questions this time. Please try again.',
      },
      busy ? 503 : 502,
    )
  }

  // 9. Save cache entry and questions
  const { error: cacheInsertError } = await admin.from('practice_generation_cache').upsert(
    {
      cache_key: cacheKey,
      unit_id: unitId,
      question_type: questionType,
      question_count: count,
      topic_set_hash: topicSetHash,
      prompt_version: PROMPT_VERSION,
      model,
    },
    { onConflict: 'cache_key', ignoreDuplicates: true },
  )
  const { data: cacheEntry } = cacheInsertError
    ? { data: null }
    : await admin.from('practice_generation_cache').select('id').eq('cache_key', cacheKey).maybeSingle()

  const { data: saved, error: saveError } = await admin
    .from('practice_questions')
    .insert(
      questions.map((q) => ({
        unit_id: unitId,
        cache_id: cacheEntry?.id ?? null,
        question: q.question,
        model_answer: q.model_answer,
        topic: q.topic,
        question_type: q.question_type,
        difficulty: q.difficulty,
        created_by: userId,
      })),
    )
    .select('id, question, model_answer, topic, question_type, difficulty')

  if (saveError || !saved) {
    console.error('generate-questions: could not save questions', saveError?.code)
    await refund()
    await logUsage(admin, {
      ...baseLog,
      status: 'provider_error',
      model,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      latency_ms: Date.now() - startedAt,
      error_code: 'save_failed',
    })
    return json({ error: 'server_error', message: 'Questions were generated but could not be saved. Please try again.' }, 500)
  }

  await logUsage(admin, {
    ...baseLog,
    status: 'success',
    model,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    latency_ms: Date.now() - startedAt,
  })

  return json({
    questions: saved as ApiQuestion[],
    cached: false,
    quota: quotaPayload(r.used, r.daily_limit),
  })
})
