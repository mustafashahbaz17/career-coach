// /vent — Vent space: a calm, private chat with Coach Capy about recruitment stress (every plan).
//  - The chat itself (history, sending, deleting) is in src/lib/useVentChat.ts, shared with the pop-up (VentDock).
//  - History comes from `vent_messages` (the student's own rows; n8n writes both sides after its safety check).
//  - Sending calls the n8n webhook `vent-message` with { message } (PROPOSED contract, see docs/PAGES.md).
//    Reply: { ok: true, reply, safety_label: 'ok'|'distress'|'crisis', show_helplines }.
//  - A small "not a crisis service" line with Rescue 1122 is always on screen. When n8n says show_helplines
//    (or labels the message 'crisis'), a clear helpline card appears with the reply. Helplines: src/lib/helplines.ts.
//  - "Delete my history" removes all the student's vent messages (allowed by row-level security).
// Reads: vent_messages (own). Writes: deletes own vent_messages. Webhooks: vent-message.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import ErrorNotice from '../../components/ErrorNotice'
import BaraPose from '../../components/mascot/BaraPose'
import { HelplineCard, HelplineList } from '../../components/VentHelplines'
import { EMERGENCY } from '../../lib/helplines'
import { useVentChat, VENT_DELETE_FAILED as DELETE_FAILED, VENT_LOAD_FAILED as LOAD_FAILED, VENT_MAX_CHARS as MAX_CHARS, VENT_STARTERS as STARTERS } from '../../lib/useVentChat'

export default function Vent() {
  const { msgs, loading, loadFailed, load, draft, setDraft, sending, failure, setFailure, lastText, send,
    deleting, deleteFailed, setDeleteFailed, deleteAll: deleteEverything, over, crisisShown } = useVentChat()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showAllHelp, setShowAllHelp] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)

  // Keep the newest message in view
  useEffect(() => {
    if (!loading) endRef.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [msgs.length, sending, loading])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send(draft)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter adds a new line (and never while typing with an input method)
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send(draft)
    }
  }

  async function deleteAll() {
    if (await deleteEverything()) setConfirmDelete(false)
  }


  return (
    <div className="wrap vent-page" style={{ paddingTop: 'clamp(16px,3vw,30px)' }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Vent space</h1>
          <p className="muted">Rejections, deadlines, pressure from home: say it here. Coach Capy listens and helps you think it through.</p>
        </div>
        <BaraPose pose="vent" size={96} label="Coach Capy, sitting calmly" />
      </div>

      <div className="vent-grid">
        <section className="card vent-chat" aria-label="Your conversation with Coach Capy">
          <div className="vent-log" role="log" aria-live="polite" aria-relevant="additions">
            {loading ? (
              <div className="row" role="status"><span className="spinner" /><span className="muted">Loading your messages…</span></div>
            ) : loadFailed ? (
              <ErrorNotice failure={LOAD_FAILED} onRetry={load} />
            ) : msgs.length === 0 && !sending ? (
              <div className="vent-empty stack-m">
                <p style={{ margin: 0 }}><b>Nothing here yet.</b> Write whatever is on your mind. There’s no right way to start.</p>
                <div className="row" style={{ gap: 8 }}>
                  {STARTERS.map((s) => (
                    <button key={s} type="button" className="chip line vent-starter" onClick={() => { setDraft(s); boxRef.current?.focus() }}>{s}</button>
                  ))}
                </div>
              </div>
            ) : (
              msgs.map((m) => (
                <div key={m.id} className={`vent-msg ${m.role}`}>
                  {m.role === 'assistant' && m.helplines && <HelplineCard />}
                  <div className="vent-row">
                    {m.role === 'assistant' && <BaraPose pose="vent" size={34} motion="none" className="vent-avatar" />}
                    <div className={`vent-bubble${m.pending ? ' pending' : ''}`}>
                      <span className="sr-only">{m.role === 'user' ? 'You said: ' : 'Coach Capy said: '}</span>
                      {m.content}
                    </div>
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="vent-msg assistant" role="status">
                <div className="vent-row">
                  <BaraPose pose="vent" size={34} motion="none" className="vent-avatar" />
                  <div className="vent-bubble typing"><span className="sr-only">Coach Capy is writing a reply</span><i /><i /><i /></div>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {failure && (
            <ErrorNotice failure={failure} onRetry={() => void send(lastText)} retrying={sending} onDismiss={() => setFailure(null)} />
          )}

          <form className="vent-compose" onSubmit={onSubmit}>
            <label className="sr-only" htmlFor="vent-box">Your message</label>
            <textarea
              id="vent-box" ref={boxRef} className="inp" rows={3}
              placeholder="Type what’s on your mind…"
              value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown}
              aria-invalid={over ? 'true' : undefined} aria-describedby="vent-count"
              disabled={loading || loadFailed}
            />
            <div className="row between">
              <span id="vent-count" className="small muted num" style={over ? { color: 'var(--coral-d)' } : undefined}>
                {over ? `${draft.length - MAX_CHARS} characters too long` : `${draft.length} / ${MAX_CHARS}`}. Enter sends, Shift+Enter adds a line
              </span>
              <button type="submit" className="btn pri" disabled={sending || !draft.trim() || over || loading || loadFailed}>
                {sending ? <><span className="spinner" /> Sending…</> : 'Send'}
              </button>
            </div>
          </form>
        </section>

        <aside className="stack-m vent-side">
          <div className="card stack-s vent-help" aria-label="Helplines">
            <b>Not a crisis service</b>
            <p className="small" style={{ margin: 0 }}>
              Coach Capy is an AI, not a counsellor. If you or someone else is in danger, call <a href={`tel:${EMERGENCY.dial}`}><b>{EMERGENCY.number}</b></a> now.
            </p>
            {crisisShown || showAllHelp ? (
              <HelplineList />
            ) : (
              <button type="button" className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setShowAllHelp(true)}>
                Show helplines
              </button>
            )}
          </div>

          <div className="card flat stack-s">
            <b>Your privacy</b>
            <p className="small muted" style={{ margin: 0 }}>
              Only you can read these messages. They’re sent to our AI to write Coach Capy’s replies. Admins see daily counts of safety checks, never your words. You can delete everything at any time.
            </p>
            {!confirmDelete ? (
              <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setConfirmDelete(true)} disabled={msgs.length === 0 || loading}>
                Delete my history
              </button>
            ) : (
              <div className="stack-s vent-confirm" role="alert">
                <span className="small"><b>Delete all your Vent space messages?</b> This can’t be undone.</span>
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="btn sm cor" onClick={() => void deleteAll()} disabled={deleting}>
                    {deleting ? <><span className="spinner" /> Deleting…</> : 'Yes, delete everything'}
                  </button>
                  <button type="button" className="btn sm ghost" onClick={() => { setConfirmDelete(false); setDeleteFailed(false) }} disabled={deleting}>Cancel</button>
                </div>
              </div>
            )}
            {deleteFailed && <ErrorNotice failure={DELETE_FAILED} onRetry={() => void deleteAll()} retrying={deleting} />}
          </div>
        </aside>
      </div>
    </div>
  )
}
