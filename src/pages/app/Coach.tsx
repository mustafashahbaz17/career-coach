// /coach — Career coach chat: ask anything about recruitment season, answered with your profile in mind.
//  - n8n `coach-message` (built by the data lead, docs/proposed_contracts.md §6): body { message }.
//    n8n reads the recent chat from `coach_messages` and adds the student's profile, career tracks and
//    tracker as context. Reply { reply, suggestions }. After a successful reply n8n saves both turns.
//  - History loads from `coach_messages` (own rows, oldest first), so chats are kept across visits.
//    "Clear chat" deletes them (students may read and delete their own rows, never write them).
//  - Distress isn't the coach's job: the page points to the Vent space.
// Reads/deletes: own coach_messages. Webhooks: coach-message.
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { Link } from 'react-router-dom'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import BaraPose from '../../components/mascot/BaraPose'
import { useAllowance, allowanceText } from '../../lib/useAllowance'
import BaraPeek from '../../components/mascot/BaraPeek'
import TipsSlideshow, { type Tip } from '../../components/TipsSlideshow'
import { useUnsavedWork } from '../../lib/unsavedWork'

type Turn = { role: 'user' | 'assistant'; content: string; suggestions?: string[] }
type Reply = { reply: string; suggestions?: string[] }
const MAX = 1500
const LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load your chat. Please try again.', retryable: true }
const CLEAR_FAILED = 'We couldn’t clear your chat. Please try again.'
const STARTERS = [
  'Which of my career tracks should I focus on?',
  'How do I prepare for a management trainee assessment centre?',
  'What should I do this week to get ready for recruitment season?',
]

// The coach model sometimes marks words as **bold**. Show them bold instead of as raw stars; any stray ** left over is dropped.
function withBold(text: string) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part.replace(/\*\*/g, '')))
}

export default function Coach() {
  const { session } = useAuth()
  const uid = session?.user.id
  const allowance = useAllowance('coach-message')
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [clearError, setClearError] = useState('')
  const [draft, setDraft] = useState('')
  useUnsavedWork(draft.trim() !== '', 'You’ve typed a message that hasn’t been sent.')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [last, setLast] = useState('')
  const [chips, setChips] = useState<string[]>([])
  const endRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const tryAsking = (q: string) => () => { setDraft(q); boxRef.current?.focus() }
  const COACH_TIPS: Tip[] = [
    { art: 'chat', title: 'Plan your week', text: 'Which openings on my tracker should I prioritise?', action: { label: 'Ask this', run: tryAsking('Which openings on my tracker should I prioritise?') } },
    { art: 'chat', title: 'Talk about a weak spot', text: 'How do I explain a low CGPA in an interview?', action: { label: 'Ask this', run: tryAsking('How do I explain a low CGPA in an interview?') } },
    { art: 'chat', title: 'Find out what a job is like', text: 'What does a finance MT actually do day to day?', action: { label: 'Ask this', run: tryAsking('What does a finance MT actually do day to day?') } },
  ]

  const load = useCallback(async () => {
    if (!supabase || !uid) return
    setLoading(true)
    setLoadFailed(false)
    const { data, error } = await supabase.from('coach_messages').select('role, content, suggestions').order('created_at', { ascending: true }).limit(200)
    if (error) { console.error('Loading coach chat failed', error); setLoadFailed(true) }
    else {
      const rows = (data ?? []) as Turn[]
      setTurns(rows)
      const lastReply = [...rows].reverse().find((t) => t.role === 'assistant')
      setChips(Array.isArray(lastReply?.suggestions) ? lastReply!.suggestions!.slice(0, 3) : [])
    }
    setLoading(false)
  }, [uid])
  useEffect(() => { void load() }, [load])

  async function clearChat() {
    if (!supabase || !uid) return
    setClearing(true); setClearError('')
    const { error } = await supabase.from('coach_messages').delete().eq('user_id', uid)
    setClearing(false)
    if (error) { console.error('Clearing coach chat failed', error); setClearError(CLEAR_FAILED); return }
    setConfirmClear(false); setTurns([]); setChips([]); setFailure(null)
  }
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [turns.length, busy])

  async function send(text: string) {
    const message = text.trim()
    if (!message || message.length > MAX || busy) return
    setFailure(null); setChips([]); setLast(message); setDraft('')
    setTurns((t) => [...t, { role: 'user', content: message }])
    setBusy(true)
    const r = await callWorkflow<Reply>('coach-message', { message })
    setBusy(false)
    allowance.refresh()
    if (r.ok) {
      setTurns((t) => [...t, { role: 'assistant', content: r.data.reply || '…', suggestions: r.data.suggestions || [] }])
      setChips((r.data.suggestions || []).slice(0, 3))
      return
    }
    setTurns((t) => t.slice(0, -1)) // take the unsent message back out…
    setDraft(message) // …and put it back in the box
    setFailure(r.code === 'bad_input' ? { ...r, message: 'That message couldn’t be sent. Please check it isn’t empty or too long.', retryable: false } : r)
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft) }
  }

  const allow = allowanceText(allowance, 'messages')
  const over = draft.length > MAX

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Coach</h1>
          <p className="muted">Ask Bara anything about recruitment season. Answers use your profile, career tracks and tracker.</p>
        </div>
        <BaraPeek pose="hello" />
      </div>

      <div className="tool-grid">
        <section className="card vent-chat" aria-label="Your conversation with your coach">
          <div className="vent-log" role="log" aria-live="polite" aria-relevant="additions">
            {loading ? (
              <div className="row" role="status"><span className="spinner" /><span className="muted">Loading your chat…</span></div>
            ) : loadFailed ? (
              <ErrorNotice failure={LOAD_FAILED} onRetry={load} />
            ) : turns.length === 0 && !busy ? (
              <div className="vent-empty stack-m">
                <p style={{ margin: 0 }}><b>What would you like help with?</b> Try one of these:</p>
                <div className="row" style={{ gap: 8 }}>
                  {STARTERS.map((s) => <button key={s} type="button" className="chip line vent-starter" onClick={() => { setDraft(s); boxRef.current?.focus() }}>{s}</button>)}
                </div>
              </div>
            ) : turns.map((t, i) => (
              <div key={i} className={`vent-msg ${t.role}`}>
                <div className="vent-row">
                  {t.role === 'assistant' && <BaraPose pose="hello" size={34} motion="none" className="vent-avatar" />}
                  <div className="vent-bubble"><span className="sr-only">{t.role === 'user' ? 'You said: ' : 'Coach said: '}</span>{t.role === 'assistant' ? withBold(t.content) : t.content}</div>
                </div>
              </div>
            ))}
            {busy && (
              <div className="vent-msg assistant" role="status">
                <div className="vent-row"><BaraPose pose="hello" size={34} motion="none" className="vent-avatar" /><div className="vent-bubble typing"><span className="sr-only">Coach is writing a reply</span><i /><i /><i /></div></div>
              </div>
            )}
            <div ref={endRef} />
          </div>
          {chips.length > 0 && !busy && (
            <div className="row" style={{ gap: 8 }}>{chips.map((c) => <button key={c} type="button" className="chip line vent-starter" onClick={() => void send(c)}>{c}</button>)}</div>
          )}
          {failure && <ErrorNotice failure={failure} onRetry={() => void send(last)} retrying={busy} onDismiss={() => setFailure(null)} />}
          <form className="vent-compose" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(draft) }}>
            <label className="sr-only" htmlFor="coach-box">Your question</label>
            <textarea id="coach-box" ref={boxRef} className="inp" rows={3} placeholder="Ask your coach…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} aria-invalid={over ? 'true' : undefined} disabled={loading || loadFailed} />
            <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="small muted num" style={over ? { color: 'var(--coral-d)' } : undefined}>{over ? `${draft.length - MAX} characters too long` : `${draft.length} / ${MAX}`}{allow && `. ${allow}`}</span>
              <div className="row" style={{ gap: 8 }}>
                {turns.length > 0 && !confirmClear && <button type="button" className="btn ghost sm" onClick={() => setConfirmClear(true)} disabled={busy}>Clear chat</button>}
                <button type="submit" className="btn pri" disabled={busy || !draft.trim() || over || allowance.left === 0 || loading || loadFailed}>{busy ? <><span className="spinner" /> Sending…</> : 'Send'}</button>
              </div>
            </div>
          </form>
          {confirmClear && (
            <div className="row small vent-confirm" role="alert" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span><b>Clear your whole coach chat?</b> This deletes it for good.</span>
              <button type="button" className="btn sm cor" onClick={() => void clearChat()} disabled={clearing}>{clearing ? <><span className="spinner" /> Clearing…</> : 'Yes, clear it'}</button>
              <button type="button" className="btn ghost sm" onClick={() => { setConfirmClear(false); setClearError('') }} disabled={clearing}>Cancel</button>
            </div>
          )}
          {clearError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{clearError}</span>}
        </section>
        <aside className="tool-side stack-m">
          <TipsSlideshow tips={COACH_TIPS} label="Questions to try" />
          <div className="card flat stack-s flexcol">
            <b>About this chat</b>
            <span className="small muted">Your chat is saved to your account so you can pick up where you left off. Only you can see it, and Clear chat deletes it.</span>
            <span className="small">Feeling overwhelmed rather than stuck? <Link to="/vent">The Vent space</Link> is for that.</span>
          </div>
        </aside>
      </div>
    </div>
  )
}
