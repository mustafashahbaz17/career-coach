// A small Vent space pop-up: a round button in the bottom-right corner of the Dashboard, Tracker and Matches
// pages that opens a chat with Coach Capy right there, so a student doesn't have to leave the page to vent.
// Same chat as /vent (src/lib/useVentChat.ts): same history, same webhook, same safety helplines.
// Nothing is loaded until it's opened the first time. Escape or × closes it and focus returns to the button.
// Reads: vent_messages (own, once opened). Webhooks: vent-message.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import ErrorNotice from './ErrorNotice'
import BaraPose from './mascot/BaraPose'
import { HelplineCard } from './VentHelplines'
import { EMERGENCY } from '../lib/helplines'
import { useVentChat, VENT_LOAD_FAILED, VENT_MAX_CHARS, VENT_STARTERS } from '../lib/useVentChat'

export default function VentDock() {
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState(false) // stays true after the first open, so the chat loads once
  const chat = useVentChat(opened)
  const { msgs, loading, loadFailed, load, draft, setDraft, sending, failure, setFailure, lastText, send, over } = chat
  const btnRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  function show() { window.dispatchEvent(new CustomEvent('cc:dock-open', { detail: 'vent' })); setOpened(true); setOpen(true) }
  function hide() { setOpen(false); btnRef.current?.focus() }

  // Focus the message box when opening; Escape closes
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => boxRef.current?.focus(), 30)
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', onKey) }
  }, [open])

  // If the Outfit & Photo Check panel opens, this one closes
  useEffect(() => {
    const onDock = (e: Event) => { if ((e as CustomEvent).detail !== 'vent') setOpen(false) }
    window.addEventListener('cc:dock-open', onDock)
    return () => window.removeEventListener('cc:dock-open', onDock)
  }, [])

  // Keep the newest message in view
  useEffect(() => {
    if (open && !loading) endRef.current?.scrollIntoView({ block: 'end', behavior: 'auto' })
  }, [open, msgs.length, sending, loading])

  function onSubmit(e: FormEvent) { e.preventDefault(); void send(draft) }
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(draft) }
  }

  return (
    <>
      <button ref={btnRef} type="button" className={`vdock-btn${open ? ' on' : ''}`} onClick={open ? hide : show}
        aria-expanded={open} aria-controls="vent-dock" aria-label={open ? 'Close the Vent space' : 'Open the Vent space: talk to Coach Capy'}>
        {open
          ? <svg width="22" height="22" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          : <BaraPose pose="vent" size={54} motion="none" />}
        {!open && <span className="vdock-btn-t" aria-hidden="true">Wanna vent?</span>}
      </button>

      <section id="vent-dock" className="vdock" role="dialog" aria-modal="false" aria-labelledby="vdock-h" hidden={!open}>
        <header className="vdock-head">
          <div>
            <h2 id="vdock-h">Vent space</h2>
            <p>Not a crisis service. In danger? Call <a href={`tel:${EMERGENCY.dial}`}><b>{EMERGENCY.number}</b></a>.</p>
          </div>
          <Link className="vdock-full" to="/vent">Full page</Link>
          <button type="button" className="vdock-x" onClick={hide} aria-label="Close the Vent space">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
        </header>

        <div className="vdock-log vent-log" role="log" aria-live="polite" aria-relevant="additions">
          {loading ? (
            <div className="row" role="status"><span className="spinner" /><span className="muted small">Loading your messages…</span></div>
          ) : loadFailed ? (
            <ErrorNotice failure={VENT_LOAD_FAILED} onRetry={load} />
          ) : msgs.length === 0 && !sending ? (
            <div className="stack-s">
              <p className="small" style={{ margin: 0 }}><b>Nothing here yet.</b> Write whatever is on your mind. There’s no right way to start.</p>
              <div className="vdock-starters">
                {VENT_STARTERS.map((s) => (
                  <button key={s} type="button" className="chip line vent-starter" onClick={() => { setDraft(s); boxRef.current?.focus() }}>{s}</button>
                ))}
              </div>
            </div>
          ) : (
            msgs.map((m) => (
              <div key={m.id} className={`vent-msg ${m.role}`}>
                {m.role === 'assistant' && m.helplines && <HelplineCard />}
                <div className="vent-row">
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
              <div className="vent-row"><div className="vent-bubble typing"><span className="sr-only">Coach Capy is writing a reply</span><i /><i /><i /></div></div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {failure && <ErrorNotice failure={failure} onRetry={() => void send(lastText)} retrying={sending} onDismiss={() => setFailure(null)} />}

        <form className="vdock-compose" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="vdock-box">Your message</label>
          <textarea id="vdock-box" ref={boxRef} className="inp" rows={2} placeholder="Type what’s on your mind…"
            value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown}
            aria-invalid={over ? 'true' : undefined} aria-describedby="vdock-count" disabled={loading || loadFailed} />
          <div className="row between">
            <span id="vdock-count" className="small muted num" style={over ? { color: 'var(--coral-d)' } : undefined}>
              {over ? `${draft.length - VENT_MAX_CHARS} characters too long` : `${draft.length} / ${VENT_MAX_CHARS}`}
            </span>
            <button type="submit" className="btn pri sm" disabled={sending || !draft.trim() || over || loading || loadFailed}>
              {sending ? <><span className="spinner" /> Sending…</> : 'Send'}
            </button>
          </div>
          <span className="vdock-note">Only you can read these. Coach Capy is an AI; your words go to it to write the reply. Delete them on the full page.</span>
        </form>
      </section>
    </>
  )
}
