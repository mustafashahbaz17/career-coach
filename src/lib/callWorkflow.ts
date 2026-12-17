// The ONE helper every page uses to call our n8n backend (see "Website ⇄ n8n webhook contract" in the briefs).
//
// What it does, in order:
//   1. Builds the address: VITE_N8N_BASE_URL + '/' + path   (e.g. https://n8n.devplusops.com/webhook/onboard-tracks)
//   2. Sends POST with a JSON body and the header  Authorization: Bearer <the student's Supabase access token>
//      — n8n uses that token to check who is calling.
//   3. Gives up after options.timeoutMs (default 60 s; linkedin-import uses 90 s).
//   4. Always returns  { ok: true, data }  or  { ok: false, code, message, retryable, used?, limit? }.  It never throws,
//      so a page can never crash because n8n is down.
//
// Rules:
//   HTTP 401                        → code 'not_signed_in' (we sign the student out; the page sends them to sign-in)
//   JSON reply with ok: false       → use the code n8n sent
//   timeout / network / bad JSON / any other HTTP error → code 'ai_unavailable'
import { supabase } from './supabase'

export type WorkflowCode =
  | 'not_signed_in'
  | 'bad_input'
  | 'bad_url'
  | 'profile_empty'
  | 'import_failed'
  | 'limit_reached'
  | 'bad_image'
  | 'ai_unavailable'

export type WorkflowFailure = {
  ok: false
  code: WorkflowCode | string
  message: string
  retryable: boolean
  used?: number
  limit?: number
  reason?: string // bad_image: no_person | not_a_photo | too_dark_or_blurry
  hint?: string // job-fit-check: which kind of bad_url / bad_input / import_failed (paste_text, not_a_link, text_too_short, nothing_sent)
  // Set when n8n never answered properly (switched off, down, timed out, bad reply). n8n couldn't log
  // these itself, so callWorkflow logs them through log_client_failure (supabase/24).
  unreached?: string
}

export type WorkflowResult<T> = { ok: true; data: T } | WorkflowFailure

export type CallOptions = { timeoutMs?: number }

// The exact messages from the Shared contracts.
// Features that are part of the Pro plan (Pro and Premium). Everything else with a limit of 0 is Premium only.
const PRO_FEATURES = new Set(['outfit-check'])

const BAD_IMAGE_REASON: Record<string, string> = {
  no_person: 'We can’t see a person in this photo. Try again with you in the frame.',
  not_a_photo: 'That doesn’t look like a photo of you. Try another one.',
  too_dark_or_blurry: 'Too dark or blurry to check. Try near a window.',
}

export function messageFor(code: string, limit?: number, reason?: string, path?: string): string {
  switch (code) {
    case 'not_signed_in':
      return 'Please sign in again.'
    case 'bad_input':
      return "Something in the form isn't right. Please check it and try again."
    case 'bad_url':
      return "That doesn't look like a LinkedIn profile link."
    case 'profile_empty':
      return "We couldn't read details from that profile (it may be private). Please fill in the form below."
    case 'import_failed':
      return "LinkedIn import isn't working right now. You can try again or fill in the form below."
    case 'bad_image':
      return (reason && BAD_IMAGE_REASON[reason]) || 'We couldn’t check that photo. Try another one.'
    case 'limit_reached':
      return limit === 0
        ? (path && PRO_FEATURES.has(path.replace(/^\/+/, '')) ? 'This is part of the Pro plan.' : 'This is part of the Premium plan.')
        : `You've used all ${limit ?? 'of these'} this month. They reset on the 1st, or you can upgrade.`
    case 'ai_unavailable':
    default:
      return 'Our AI is having a moment. Your work is saved; please try again.'
  }
}

// Which codes are worth a "Try again" button if n8n doesn't say.
const RETRYABLE_BY_DEFAULT = new Set(['ai_unavailable', 'import_failed'])

function failure(code: string, extra: Partial<WorkflowFailure> = {}, path?: string): WorkflowFailure {
  return {
    ok: false,
    code,
    message: messageFor(code, extra.limit, extra.reason, path),
    retryable: extra.retryable ?? RETRYABLE_BY_DEFAULT.has(code),
    ...(extra.used !== undefined ? { used: extra.used } : {}),
    ...(extra.limit !== undefined ? { limit: extra.limit } : {}),
    ...(extra.reason !== undefined ? { reason: extra.reason } : {}),
    ...(extra.hint !== undefined ? { hint: extra.hint } : {}),
    ...(extra.unreached !== undefined ? { unreached: extra.unreached } : {}),
  }
}

// The core, without Supabase, so it can be tested on its own.
export async function callWorkflowWith<T = Record<string, unknown>>(
  baseUrl: string | undefined,
  accessToken: string | undefined,
  path: string,
  body: unknown = {},
  options: CallOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<WorkflowResult<T>> {
  if (!accessToken) return failure('not_signed_in')
  if (!baseUrl) {
    console.error('VITE_N8N_BASE_URL is not set')
    return failure('ai_unavailable')
  }

  const url = `${baseUrl.trim().replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60000)

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    })

    if (res.status === 401) return failure('not_signed_in')

    let json: unknown
    try {
      json = await res.json()
    } catch {
      console.error(`n8n ${path}: reply was not JSON (HTTP ${res.status})`)
      return failure('ai_unavailable', { unreached: `Reply was not JSON (HTTP ${res.status})` })
    }

    if (json && typeof json === 'object' && (json as { ok?: unknown }).ok === false) {
      const j = json as { code?: string; retryable?: boolean; used?: number; limit?: number; reason?: string; hint?: string }
      return failure(j.code || 'ai_unavailable', { retryable: j.retryable, used: j.used, limit: j.limit, reason: j.reason, hint: j.hint }, path)
    }

    if (!res.ok || !json || typeof json !== 'object' || (json as { ok?: unknown }).ok !== true) {
      console.error(`n8n ${path}: unexpected reply (HTTP ${res.status})`, json)
      return failure('ai_unavailable', { unreached: `Unexpected reply (HTTP ${res.status})` })
    }

    const { ok: _ok, ...data } = json as Record<string, unknown>
    void _ok
    return { ok: true, data: data as T }
  } catch (err) {
    // Timeout (abort), network down, CORS blocked, n8n offline…
    console.error(`n8n ${path}: request failed`, err)
    const timedOut = err instanceof DOMException && err.name === 'AbortError'
    return failure('ai_unavailable', { unreached: timedOut ? 'Timed out waiting for the workflow' : 'Could not reach the workflow (network or switched off)' })
  } finally {
    clearTimeout(timer)
  }
}

// What pages call:  const r = await callWorkflow('onboard-tracks', {})
export async function callWorkflow<T = Record<string, unknown>>(
  path: string,
  body: unknown = {},
  options: CallOptions = {},
): Promise<WorkflowResult<T>> {
  let token: string | undefined
  try {
    token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined
  } catch {
    token = undefined
  }

  const result = await callWorkflowWith<T>(import.meta.env.VITE_N8N_BASE_URL as string | undefined, token, path, body, options)

  // n8n never answered properly, so it couldn't log this failure itself: log it from here so it shows
  // in Admin → Failures. Best effort: the student sees the polite message whatever happens.
  if (!result.ok && result.unreached && supabase) {
    void supabase.rpc('log_client_failure', { p_workflow: path, p_error_message: result.unreached })
      .then(({ error }) => { if (error) console.error('Logging the failure failed', error) })
  }

  // Not signed in any more: sign out here. The app notices and private pages send the student to /signin.
  if (!result.ok && result.code === 'not_signed_in' && supabase) {
    await supabase.auth.signOut().catch(() => undefined)
  }
  return result
}
