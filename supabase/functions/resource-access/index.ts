// StudyWings — resource-access Edge Function
// Returns a short-lived signed URL for a published resource PDF.
//  * Requires a signed-in, active user (anonymous requests are rejected).
//  * The resource is read with the caller's JWT, so RLS decides visibility
//    (published + not soft-deleted).
//  * mode "download" is refused unless resources.allow_download is true.
//  * Signing uses the service role, which never leaves this function.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

const VIEW_TTL_SECONDS = 600
const DOWNLOAD_TTL_SECONDS = 120

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const Body = z.object({
  resource_id: z.string().uuid(),
  mode: z.enum(['view', 'download']),
})

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function safeFileName(title: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80)
  return `${base || 'studywings-resource'}.pdf`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error('resource-access: missing Supabase environment variables')
    return json({ error: 'server_misconfigured' }, 500)
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401)

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await userClient.auth.getUser()
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401)

  let body: z.infer<typeof Body>
  try {
    body = Body.parse(await req.json())
  } catch {
    return json({ error: 'invalid_request' }, 400)
  }

  const { data: profile, error: profileError } = await userClient
    .from('profiles')
    .select('is_active')
    .eq('id', userData.user.id)
    .maybeSingle()
  if (profileError) return json({ error: 'server_error' }, 500)
  if (!profile?.is_active) return json({ error: 'account_inactive' }, 403)

  // RLS: students only see published, non-deleted rows. The explicit filter
  // keeps admins from signing URLs for soft-deleted resources here.
  const { data: resource, error: resourceError } = await userClient
    .from('resources')
    .select('id, title, storage_path, allow_download')
    .eq('id', body.resource_id)
    .is('deleted_at', null)
    .maybeSingle()
  if (resourceError) return json({ error: 'server_error' }, 500)
  if (!resource) return json({ error: 'not_found' }, 404)

  if (body.mode === 'download' && !resource.allow_download) {
    return json({ error: 'download_not_allowed' }, 403)
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const ttl = body.mode === 'download' ? DOWNLOAD_TTL_SECONDS : VIEW_TTL_SECONDS
  const { data: signed, error: signError } = await admin.storage
    .from('resources')
    .createSignedUrl(
      resource.storage_path,
      ttl,
      body.mode === 'download' ? { download: safeFileName(resource.title) } : undefined,
    )

  if (signError || !signed?.signedUrl) {
    console.error('resource-access: could not sign', resource.id, signError?.message)
    return json({ error: 'file_unavailable' }, 502)
  }

  return json({
    url: signed.signedUrl,
    expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
    allow_download: resource.allow_download,
  })
})
