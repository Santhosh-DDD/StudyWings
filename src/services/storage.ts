import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { z } from 'zod'
import { supabase } from '../lib/supabase'

/**
 * Resource file access. Signed URLs come only from the `resource-access`
 * Edge Function, which checks the user, the resource and allow_download.
 * Direct client signing of published files is blocked by storage RLS.
 */

export type AccessMode = 'view' | 'download'

const AccessResponse = z.object({
  url: z.url(),
  expires_at: z.string(),
  allow_download: z.boolean(),
})

export type AccessErrorCode =
  | 'unauthorized'
  | 'account_inactive'
  | 'not_found'
  | 'download_not_allowed'
  | 'file_unavailable'
  | 'invalid_request'
  | 'network'
  | 'server_error'

const MESSAGES: Record<AccessErrorCode, string> = {
  unauthorized: 'Please sign in to open this resource.',
  account_inactive: 'Your account is deactivated. Contact an administrator.',
  not_found: 'This resource is no longer available.',
  download_not_allowed: 'Downloading is turned off for this resource. You can still view it here.',
  file_unavailable: 'The PDF file is temporarily unavailable. Please try again later.',
  invalid_request: 'This link is not valid.',
  network: 'Could not reach the server. Check your connection and try again.',
  server_error: 'Something went wrong while opening the file. Please try again.',
}

export class AccessError extends Error {
  readonly code: AccessErrorCode
  constructor(code: AccessErrorCode) {
    super(MESSAGES[code])
    this.name = 'AccessError'
    this.code = code
  }
}

async function requestAccess(resourceId: string, mode: AccessMode) {
  const { data, error } = await supabase.functions.invoke('resource-access', {
    body: { resource_id: resourceId, mode },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let code: AccessErrorCode = 'server_error'
      try {
        const body = (await error.context.json()) as { error?: string }
        if (body.error && body.error in MESSAGES) code = body.error as AccessErrorCode
      } catch {
        /* keep server_error */
      }
      throw new AccessError(code)
    }
    if (error instanceof FunctionsFetchError) throw new AccessError('network')
    throw new AccessError('server_error')
  }
  const parsed = AccessResponse.safeParse(data)
  if (!parsed.success) throw new AccessError('server_error')
  return parsed.data
}

/**
 * Loads the PDF bytes for in-page viewing. If the signed URL has expired
 * (or storage rejects it), a fresh URL is requested once.
 */
export async function fetchResourcePdf(resourceId: string): Promise<Uint8Array> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const access = await requestAccess(resourceId, 'view')
    let res: Response
    try {
      res = await fetch(access.url)
    } catch {
      throw new AccessError('network')
    }
    if (res.ok) return new Uint8Array(await res.arrayBuffer())
    // 400/401/403 from storage usually means an expired/invalid token: retry once.
    if (![400, 401, 403].includes(res.status) || attempt === 1) {
      throw new AccessError(res.status === 404 ? 'file_unavailable' : 'server_error')
    }
  }
  throw new AccessError('server_error')
}

/** Starts a browser download. The server refuses when downloads are disabled. */
export async function downloadResource(resourceId: string): Promise<void> {
  const access = await requestAccess(resourceId, 'download')
  const a = document.createElement('a')
  a.href = access.url
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Records a view (keeps the latest 20 per user). Failures are non-critical. */
export async function recordResourceView(resourceId: string): Promise<boolean> {
  const { error } = await supabase.rpc('record_resource_view', { p_resource_id: resourceId })
  return !error
}
