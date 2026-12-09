// Voice interview: one voice call per question with the course's voice platform (devplusops / Zopyop SDK).
// Spec: Muntaha's voice_interview_spec.md (8 Dec). The agent reads the question aloud, listens and says only
// "Thank you."; it never grades. What the student says comes back as text (`message` events with
// role 'user'), and that text goes to interview-grading exactly like a typed answer.
//
// - Interview practice is voice only (Eliza's decision, 9 Dec). The SDK script loads only on the interview
//   page, when a session is being set up (prepareVoice), never on other pages.
// - The embed token is public by design (it only starts calls for our agent, only from our site's
//   addresses), but it still lives in an environment variable so it can be changed: VITE_VOICE_EMBED_TOKEN.
//   Without it, interview practice says voice isn't available.
// - Event names and payloads come from the SDK itself (checked 8 Dec): call-start, call-end {reason},
//   speech-start / speech-end (the agent talking), message {type:'transcript', role, text, final},
//   error {code, message}. getAudioBands() measures the AGENT's audio, so Coach Capy's mouth can only follow him.
import { useCallback, useEffect, useRef, useState } from 'react'

const SDK_URL = 'https://embed.zopyop.ai/voice-agent-sdk.js'
const ENDPOINT = 'https://embed.zopyop.ai'
export const VOICE_AGENT_ID = '0b6ec39a-1a3a-40a4-b572-654ffec92c5e' // "Career Coach interviewer" (not a secret)
const TOKEN = (import.meta.env.VITE_VOICE_EMBED_TOKEN as string | undefined)?.trim() || ''

/** Can this browser do voice practice at all? (token set, a microphone API exists) */
export const voiceAvailable = () => !!TOKEN && typeof navigator !== 'undefined' && !!navigator.mediaDevices

type VoiceEvent = 'call-start' | 'call-end' | 'speech-start' | 'speech-end' | 'message' | 'error'
type Msg = { type?: string; role?: 'user' | 'assistant'; text?: string; final?: boolean }
type Agent = {
  start: (agentId: string, opts: { variableValues: Record<string, string> }) => Promise<void> | void
  stop: () => void
  on: (event: VoiceEvent, cb: (e: never) => void) => void
  getAudioBands?: () => { bands: number[]; level: number }
}
declare global { interface Window { VoiceAgentSDK?: { VoiceAgent: new (o: { endpoint: string; embedToken: string }) => Agent } } }

let sdkPromise: Promise<void> | null = null
function loadSdk(): Promise<void> {
  if (window.VoiceAgentSDK) return Promise.resolve()
  sdkPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SDK_URL
    s.async = true
    const t = window.setTimeout(() => reject(new Error('sdk-timeout')), 15000)
    s.onload = () => { window.clearTimeout(t); window.VoiceAgentSDK ? resolve() : reject(new Error('sdk-missing')) }
    s.onerror = () => { window.clearTimeout(t); reject(new Error('sdk-load-failed')) }
    document.head.appendChild(s)
  }).catch((e) => { sdkPromise = null; throw e })
  return sdkPromise
}

export type VoiceState = 'idle' | 'connecting' | 'live' | 'failed'

/** Why voice can't be used right now. Each has its own message, so a student (or we) can see the cause. */
export type VoiceProblem = 'blocked' | 'no_mic' | 'mic_busy' | 'sdk' | 'call' | 'unavailable'
export const VOICE_PROBLEMS: Record<VoiceProblem, string> = {
  blocked: 'Your browser is blocking the microphone for this site. Click the icon next to the address, set Microphone to Allow, then try again.',
  no_mic: 'We couldn’t find a microphone. Plug one in or check your sound settings, then try again.',
  mic_busy: 'Another app is using your microphone (for example Zoom, Meet or WhatsApp). Close it, then try again.',
  sdk: 'The voice service didn’t load. Check your connection, or turn off any ad blocker for this site, then try again.',
  call: 'The voice call couldn’t start. Please try again in a moment.',
  unavailable: 'Voice practice isn’t available in this browser. Try the latest Chrome, Edge or Safari.',
}

function micProblem(e: unknown): VoiceProblem {
  const name = (e as { name?: string })?.name || ''
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'blocked'
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'no_mic'
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'mic_busy'
  return 'call'
}
function errorProblem(e: { code?: string; message?: string } | undefined): VoiceProblem {
  const t = `${e?.code ?? ''} ${e?.message ?? ''}`.toLowerCase()
  if (/permission|notallowed|denied|blocked/.test(t)) return 'blocked'
  if (/notfound|no microphone|no audio input|device not found/.test(t)) return 'no_mic'
  if (/notreadable|in use|busy|could not start audio/.test(t)) return 'mic_busy'
  return 'call'
}

/**
 * Before a session is created (and counted), check the microphone and load the voice service, so a blocked
 * mic doesn't use up one of the student's monthly sessions. Returns null when everything is ready.
 */
export async function prepareVoice(): Promise<VoiceProblem | null> {
  if (!voiceAvailable()) return 'unavailable'
  const sdk = loadSdk().then(() => null, () => 'sdk' as const)
  let mic: VoiceProblem | null = null
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((t) => t.stop())
  } catch (e) { mic = micProblem(e) }
  return mic ?? (await sdk)
}

/**
 * One voice call at a time. `ask(...)` starts a call for a question; `finish()` ends it and returns
 * what the student said. `talking` is true while the agent speaks; `level()` is his audio level (0 to 1).
 */
export function useVoiceInterviewer() {
  const agent = useRef<Agent | null>(null)
  const finals = useRef<string[]>([])
  const [heard, setHeard] = useState('') // final text so far
  const [interim, setInterim] = useState('') // words still being recognised
  const [talking, setTalking] = useState(false)
  const [state, setState] = useState<VoiceState>('idle')
  const [problem, setProblem] = useState<VoiceProblem | null>(null)
  // When the agent finished reading the question (its first speech-end in this call). The timer and
  // seconds_taken start here, so reading time isn't counted against the student.
  const [readAt, setReadAt] = useState(0)
  const live = useRef(false)
  const readTimer = useRef(0)
  const spoke = useRef(false) // has the agent started speaking in this call?

  const reset = () => { finals.current = []; setHeard(''); setInterim(''); setTalking(false); setProblem(null); setReadAt(0); spoke.current = false; window.clearTimeout(readTimer.current) }

  const gen = useRef(0) // which question's call is current; an older call that finishes connecting is stopped

  /** Start a call for one question. Resolves false (with `problem` set) if the call couldn't start. */
  const ask = useCallback(async (v: { question: string; number: number; total: number; role: string }) => {
    try { agent.current?.stop() } catch { /* already stopped */ }
    agent.current = null
    const my = ++gen.current
    const current = () => my === gen.current && live.current
    reset(); setState('connecting'); live.current = true
    try {
      await loadSdk()
      if (!current()) return false
      // A new agent for every question: no events from an earlier call can reach this one
      const a = new window.VoiceAgentSDK!.VoiceAgent({ endpoint: ENDPOINT, embedToken: TOKEN })
      agent.current = a
      // The SDK's call-start didn't fire in Muntaha's test, so the call counts as live once the agent speaks.
      a.on('speech-start', () => {
        if (!current()) return
        setTalking(true); setState('live')
        // Coach Capy has started reading: wait for him to finish (speech-end), with a long safety cap
        if (!spoke.current) {
          spoke.current = true
          window.clearTimeout(readTimer.current)
          readTimer.current = window.setTimeout(() => { if (current()) setReadAt((t) => t || Date.now()) }, 45000)
        }
      })
      a.on('speech-end', () => {
        if (!current()) return
        setTalking(false)
        setReadAt((t) => t || Date.now()) // only the first one: later "Thank you." or a repeat doesn't restart the clock
      })
      a.on('message', (m: Msg) => {
        if (!current() || m.role !== 'user' || !m.text) return
        const text = m.text.trim()
        if (!m.final) { setInterim(text); return }
        if (text && finals.current[finals.current.length - 1] !== text) finals.current.push(text)
        setHeard(finals.current.join(' ')); setInterim('')
      })
      a.on('call-end', () => { if (current()) setTalking(false) })
      a.on('error', (e: { code?: string; message?: string }) => {
        console.error('Voice call error', e?.code, e?.message)
        if (!current()) return
        live.current = false; setTalking(false); setState('failed'); setProblem(errorProblem(e))
        try { a.stop() } catch { /* already stopped */ }
      })
      await a.start(VOICE_AGENT_ID, { variableValues: {
        question: v.question, question_number: String(v.number), total_questions: String(v.total), role_title: v.role,
      } })
      // The student ended the session or left while we were connecting: hang up straight away
      if (!current()) { try { a.stop() } catch { /* ignore */ } return false }
      setState((st) => (st === 'connecting' ? 'live' : st))
      // If Coach Capy never starts speaking, start the clock 8 s after the call went live
      if (!spoke.current) readTimer.current = window.setTimeout(() => { if (current() && !spoke.current) setReadAt((t) => t || Date.now()) }, 8000)
      return true
    } catch (e) {
      console.error('Voice call failed to start', e)
      if (my !== gen.current) return false
      const msg = String((e as Error)?.message || '')
      live.current = false; setState('failed'); setProblem(msg.startsWith('sdk') ? 'sdk' : (e as { name?: string })?.name ? micProblem(e) : errorProblem(e as never))
      return false
    }
  }, [])

  /** End the call and return everything heard (including words still being recognised). */
  const finish = useCallback(() => {
    live.current = false; gen.current++; window.clearTimeout(readTimer.current)
    try { agent.current?.stop() } catch { /* already stopped */ }
    setTalking(false); setState('idle')
    return [...finals.current, interimRef.current].filter(Boolean).join(' ').trim()
  }, [])

  const interimRef = useRef('')
  useEffect(() => { interimRef.current = interim }, [interim])

  const level = useCallback(() => {
    try { return Math.max(0, Math.min(1, agent.current?.getAudioBands?.().level ?? 0)) } catch { return 0 }
  }, [])

  // Leaving the page (or the component) never leaves a call running
  useEffect(() => {
    const stop = () => { live.current = false; gen.current++; try { agent.current?.stop() } catch { /* ignore */ } }
    window.addEventListener('pagehide', stop)
    return () => { window.removeEventListener('pagehide', stop); stop() }
  }, [])

  return { ask, finish, heard, interim, talking, state, problem, level, readAt }
}
