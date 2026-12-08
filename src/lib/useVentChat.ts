// The Vent space chat: history, sending and deleting. Used by the full page (/vent) and the pop-up
// (src/components/VentDock.tsx) so both behave exactly the same.
//  - History comes from `vent_messages` (the student's own rows; n8n writes both sides after its safety check).
//  - Sending calls the n8n webhook `vent-message` with { message }.
//    Reply: { ok: true, reply, safety_label: 'ok'|'distress'|'crisis', show_helplines }.
//  - If sending fails, the bubble is taken back out and the words go back in the box, so nothing is lost.
// Reads: vent_messages (own). Writes: deletes own vent_messages. Webhooks: vent-message.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { callWorkflow, type WorkflowFailure } from './callWorkflow'
import { useAuth } from '../auth/AuthProvider'

export const VENT_MAX_CHARS = 2000
export const VENT_LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load your messages. Please try again.', retryable: true }
export const VENT_DELETE_FAILED = { code: 'delete_failed', message: 'We couldn’t delete your messages. Please try again.', retryable: true }
const BAD_INPUT = "That message couldn't be sent. Please check it isn't empty or too long and try again."
// Clicking one fills the box; nothing is sent until the student presses Send.
export const VENT_STARTERS = [
  'I didn’t get shortlisted and I’m feeling low.',
  'I have too many deadlines this week.',
  'Everyone around me seems to have an offer already.',
]

export type VentMsg = { id: string; role: 'user' | 'assistant'; content: string; helplines?: boolean; pending?: boolean }
type Reply = { reply: string; safety_label?: 'ok' | 'distress' | 'crisis'; show_helplines?: boolean }
type Row = { id: string; role: 'user' | 'assistant'; content: string; showed_helplines: boolean }

// enabled = false waits (the pop-up loads nothing until it's first opened)
export function useVentChat(enabled = true) {
  const { session } = useAuth()
  const uid = session?.user.id
  const [msgs, setMsgs] = useState<VentMsg[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [lastText, setLastText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)

  const load = useCallback(async () => {
    if (!supabase || !uid) return
    setLoading(true)
    setLoadFailed(false)
    const { data, error } = await supabase.from('vent_messages')
      .select('id, role, content, showed_helplines')
      .eq('user_id', uid).order('created_at', { ascending: true }).limit(200)
    if (error) { console.error('Loading vent messages failed', error); setLoadFailed(true) }
    else setMsgs((data as Row[]).map((r) => ({ id: r.id, role: r.role, content: r.content, helplines: r.role === 'assistant' && r.showed_helplines })))
    setLoading(false)
  }, [uid])

  useEffect(() => { if (enabled) void load() }, [load, enabled])

  async function send(text: string) {
    const message = text.trim()
    if (!message || message.length > VENT_MAX_CHARS || sending) return
    setFailure(null)
    setLastText(message)
    const tempId = `pending-${Date.now()}`
    setMsgs((m) => [...m, { id: tempId, role: 'user', content: message, pending: true }])
    setDraft('')
    setSending(true)
    const r = await callWorkflow<Reply>('vent-message', { message })
    setSending(false)
    if (r.ok) {
      const helplines = Boolean(r.data.show_helplines) || r.data.safety_label === 'crisis'
      setMsgs((m) => [
        ...m.map((x) => (x.id === tempId ? { ...x, pending: false } : x)),
        { id: `reply-${Date.now()}`, role: 'assistant', content: r.data.reply || '…', helplines },
      ])
      return
    }
    setMsgs((m) => m.filter((x) => x.id !== tempId))
    setDraft(message)
    setFailure(r.code === 'bad_input' ? { ...r, message: BAD_INPUT, retryable: false } : r)
  }

  // Resolves true when everything was deleted
  async function deleteAll() {
    if (!supabase || !uid) return false
    setDeleting(true)
    setDeleteFailed(false)
    const { error } = await supabase.from('vent_messages').delete().eq('user_id', uid)
    setDeleting(false)
    if (error) { console.error('Deleting vent messages failed', error); setDeleteFailed(true); return false }
    setFailure(null)
    setMsgs([])
    return true
  }

  return {
    msgs, loading, loadFailed, load, draft, setDraft, sending, failure, setFailure, lastText, send,
    deleting, deleteFailed, setDeleteFailed, deleteAll,
    over: draft.length > VENT_MAX_CHARS,
    crisisShown: msgs.some((m) => m.helplines),
  }
}
