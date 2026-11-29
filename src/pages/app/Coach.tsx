// /coach — Career coach chat: ask anything about recruitment season, answered with your profile in mind.
//  - n8n `coach-message` (PROPOSED, docs/proposed_contracts.md §6): body { message, history (last 10 turns) }.
//    n8n adds the student's profile, career tracks and tracker as context. Reply { reply, suggestions }.
//  - There's no table for coach chats, so the conversation lives in this browser tab (sessionStorage)
//    and the page says so. "New chat" clears it.
//  - Distress isn't the coach's job: the page points to the Vent space.
// Reads/writes: nothing in the database (n8n logs ai_runs). Webhooks: coach-message.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import BaraPose from '../../components/mascot/BaraPose'
import { useAllowance, allowanceText } from '../../lib/useAllowance'

type Turn = { role: 'user' | 'assistant'; content: string }
type Reply = { reply: string; suggestions?: string[] }
const MAX = 1500
const KEY = 'cc-coach-chat'
const STARTERS = [
  'Which of my career tracks should I focus on?',
  'How do I prepare for a management trainee assessment centre?',
  'What should I do this week to get ready for recruitment season?',
]

function loadChat(uid: string | undefined): Turn[] {
  try {
    const raw = sessionStorage.getItem(KEY)
    const saved = raw ? (JSON.parse(raw) as { uid: string; turns: Turn[] }) : null
    return saved && saved.uid === uid ? saved.turns : []
  } catch { return [] }
}

export default function Coach() {
  const { session } = useAuth()
  const uid = session?.user.id
  const allowance = useAllowance('coach-message')
  const [turns, setTurns] = useState<Turn[]>(() => loadChat(uid))
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [last, setLast] = useState('')
  const [chips, setChips] = useState<string[]>([])
  const endRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify({ uid, turns })) } catch { /* storage unavailable */ }
  }, [turns, uid])
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [turns.length, busy])

  async function send(text: string) {
    const message = text.trim()
    if (!message || message.length > MAX || busy) return
    const history = turns.slice(-10)
    setFailure(null); setChips([]); setLast(message); setDraft('')
    setTurns((t) => [...t, { role: 'user', content: message }])
    setBusy(true)
    const r = await callWorkflow<Reply>('coach-message', { message, history })
    setBusy(false)
    allowance.refresh()
    if (r.ok) {
      setTurns((t) => [...t, { role: 'assistant', content: r.data.reply || '…' }])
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
        <BaraPose pose="hello" size={90} label="Bara waving" />
      </div>

      <div className="tool-grid">
        <section className="card vent-chat" aria-label="Your conversation with your coach">
          <div className="vent-log" role="log" aria-live="polite" aria-relevant="additions">
            {turns.length === 0 && !busy ? (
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
                  <div className="vent-bubble"><span className="sr-only">{t.role === 'user' ? 'You said: ' : 'Coach said: '}</span>{t.content}</div>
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
            <textarea id="coach-box" ref={boxRef} className="inp" rows={3} placeholder="Ask your coach…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} aria-invalid={over ? 'true' : undefined} />
            <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="small muted num" style={over ? { color: 'var(--coral-d)' } : undefined}>{over ? `${draft.length - MAX} characters too long` : `${draft.length} / ${MAX}`}{allow && ` · ${allow}`}</span>
              <div className="row" style={{ gap: 8 }}>
                {turns.length > 0 && <button type="button" className="btn ghost sm" onClick={() => { setTurns([]); setChips([]); setFailure(null) }} disabled={busy}>New chat</button>}
                <button type="submit" className="btn pri" disabled={busy || !draft.trim() || over || allowance.left === 0}>{busy ? <><span className="spinner" /> Sending…</> : 'Send'}</button>
              </div>
            </div>
          </form>
        </section>
        <aside className="tool-side stack-m">
          <div className="card flat stack-s">
            <b>Good questions to ask</b>
            <ul className="small tool-steps">
              <li>Which openings on my tracker should I prioritise?</li>
              <li>How do I explain a low CGPA in an interview?</li>
              <li>What does a finance MT actually do day to day?</li>
            </ul>
          </div>
          <div className="card flat stack-s flexcol">
            <b>About this chat</b>
            <span className="small muted">It stays in this browser tab only and isn’t saved to your account. Close the tab or press New chat to clear it.</span>
            <span className="small">Feeling overwhelmed rather than stuck? <Link to="/vent">The Vent space</Link> is for that.</span>
          </div>
        </aside>
      </div>
    </div>
  )
}
