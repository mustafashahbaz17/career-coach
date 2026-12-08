// /interview — Interview practice (Premium): a timed mock interview with a score and feedback per answer.
//  - Setup: role (or pick from the tracker), optional career track, number of questions, time per answer.
//  - Two n8n workflows (docs/proposed_contracts.md §4):
//      `interview-questions` (start): creates the session and returns all its questions.
//      `interview-grading` (answer / abandon): grades one answer with the rubric (score, feedback,
//        rubric_scores); on the last one it also returns the summary and completes the session.
//    n8n writes interview_sessions / interview_answers; the website only reads them (past sessions list).
//  - The timer runs per question. When it reaches zero, whatever is typed is sent (empty = skipped).
//  - Free and Pro see what it does and an Upgrade button (PremiumGate); n8n also refuses them (limit 0).
//  - Answer by Type (default) or Speak. Speak = one voice call per question with the course's voice
//    platform (src/lib/voiceAgent.ts): Bara in a suit reads the question aloud, the student answers out loud,
//    checks the text we heard, then it is graded by interview-grading exactly like a typed answer.
//    If the microphone or the call fails, that question falls back to typing.
// Reads: interview_sessions, interview_answers, applications, career_tracks. Writes: nothing directly.
// Webhooks: interview-questions, interview-grading.
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import PremiumGate from '../../components/PremiumGate'
import BaraPose from '../../components/mascot/BaraPose'
import BaraInterviewer, { type InterviewerState } from '../../components/mascot/BaraInterviewer'
import { useVoiceInterviewer, voiceAvailable } from '../../lib/voiceAgent'
import { useAllowance, allowanceText } from '../../lib/useAllowance'

type Rubric = Record<string, number>
type Summary = { overall_score: number; strengths: string[]; improve: string[]; next_steps: string[] }
type StartReply = { session_id: string; questions: string[] }
type AnswerReply = { score: number; feedback: string; rubric_scores?: Rubric; band?: string; summary: Summary | null; done: boolean }
type Past = { id: string; role_title: string | null; status: string; question_count: number; overall_score: number | null; summary: Summary | null; started_at: string }
type PastAnswer = { question_index: number; question: string; answer_text: string | null; score: number | null; feedback: string | null }

const COUNTS = [3, 5, 8]
const TIMES = [{ s: 60, l: '1 minute' }, { s: 120, l: '2 minutes' }, { s: 180, l: '3 minutes' }]
const BAD_INPUT = 'Something about this session isn’t right. Please start a new one.'

export default function Interview() {
  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Interview practice</h1>
          <p className="muted">A timed mock interview for the role you want, with a score and specific feedback on every answer.</p>
        </div>
      </div>
      <PremiumGate what="Interview practice" points={[
        'Questions from a 100-question bank, matched to your career track',
        'A timer on every answer: 1, 2 or 3 minutes',
        'A score out of 10 on structure, relevance, evidence and communication',
        'A summary of your strengths and what to work on next',
      ]}>
        <Simulator />
      </PremiumGate>
    </div>
  )
}

function Simulator() {
  const { session } = useAuth()
  const uid = session?.user.id
  const allowance = useAllowance('interview-session')
  const [apps, setApps] = useState<{ id: string; title: string; organisation: string }[]>([])
  const [tracks, setTracks] = useState<{ key: string; name: string }[]>([])
  const [past, setPast] = useState<Past[]>([])
  // setup
  const [appId, setAppId] = useState('')
  const [role, setRole] = useState('')
  const [track, setTrack] = useState('')
  const [count, setCount] = useState(5)
  const [secs, setSecs] = useState(120)
  const [answerBy, setAnswerBy] = useState<'type' | 'speak'>('type')
  const [setupError, setSetupError] = useState('')
  // running
  const [sessionId, setSessionId] = useState('')
  const [total, setTotal] = useState(0)
  const [questions, setQuestions] = useState<string[]>([])
  const [q, setQ] = useState<{ index: number; text: string } | null>(null)
  const [answer, setAnswer] = useState('')
  const [left, setLeft] = useState(0)
  const [timing, setTiming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [lastCall, setLastCall] = useState<'start' | 'answer' | null>(null)
  const [result, setResult] = useState<AnswerReply | null>(null)
  const [scores, setScores] = useState<number[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const startedAt = useRef(0)
  const pending = useRef<{ text: string | null; taken: number } | null>(null)
  // voice
  const voice = useVoiceInterviewer()
  const canSpeak = voiceAvailable()
  const [qMode, setQMode] = useState<'type' | 'speak'>('type') // this question
  const [review, setReview] = useState(false) // spoken answer finished, student is checking the text
  const [voiceNote, setVoiceNote] = useState('')
  const roleRef = useRef('')

  const loadLists = useCallback(async () => {
    if (!supabase || !uid) return
    const [a, t, p] = await Promise.all([
      supabase.from('applications').select('id, title, organisation').order('created_at', { ascending: false }),
      supabase.from('career_tracks').select('key, name').order('name'),
      supabase.from('interview_sessions').select('id, role_title, status, question_count, overall_score, summary, started_at').order('started_at', { ascending: false }).limit(10),
    ])
    if (a.data) setApps(a.data as typeof apps)
    if (t.data) setTracks(t.data as typeof tracks)
    if (p.data) setPast(p.data as Past[])
    if (a.error || t.error || p.error) console.error('Loading interview lists failed', a.error || t.error || p.error)
  }, [uid])
  useEffect(() => { void loadLists() }, [loadLists])

  // Countdown for the current question
  useEffect(() => {
    if (!timing) return
    const id = window.setInterval(() => {
      const remaining = Math.max(0, secs - Math.floor((Date.now() - startedAt.current) / 1000))
      setLeft(remaining)
      if (remaining === 0) { window.clearInterval(id); setTiming(false) }
    }, 250)
    return () => window.clearInterval(id)
  }, [timing, secs])

  // Time's up: send whatever is written (or, by voice, whatever was heard)
  useEffect(() => {
    if (!(q && !timing && left === 0 && !busy && !result && !failure && startedAt.current)) return
    if (qMode === 'speak' && !review) {
      const heard = voice.finish()
      pending.current = { text: heard || null, taken: secs }
      setAnswer(heard)
    }
    void submit(true)
  }, [timing, left])

  // The call or the microphone failed: this question carries on by typing, the timer keeps going
  useEffect(() => {
    if (voice.state === 'failed' && qMode === 'speak' && !review) {
      setQMode('type'); setVoiceNote(voice.problem); setAnswer(voice.heard)
    }
  }, [voice.state])

  // Warn before leaving mid-interview
  useEffect(() => {
    if (!sessionId || summary) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [sessionId, summary])

  function showQuestion(index: number, text: string, n = total) {
    setQ({ index, text })
    setAnswer('')
    setResult(null)
    setReview(false); setVoiceNote('')
    setQMode(answerBy)
    startedAt.current = Date.now()
    setLeft(secs)
    setTiming(true)
    if (answerBy === 'speak') void voice.ask({ question: text, number: index + 1, total: n, role: roleRef.current })
  }

  // Speak: the student says they're done. Stop the call and let them check the text before it's scored.
  function doneSpeaking() {
    const heard = voice.finish()
    pending.current = { text: heard || null, taken: Math.min(secs, Math.round((Date.now() - startedAt.current) / 1000)) }
    setAnswer(heard); setTiming(false); setReview(true)
  }
  function submitSpoken() {
    pending.current = { text: answer.trim() || null, taken: pending.current?.taken ?? secs }
    void submit(true) // true: an empty answer is allowed (graded as no answer)
  }

  async function start() {
    const app = apps.find((a) => a.id === appId)
    const roleTitle = app ? `${app.title} at ${app.organisation}` : role.trim()
    if (!roleTitle) { setSetupError('Pick an application or type the role you’re practising for.'); return }
    setSetupError(''); setFailure(null); setBusy(true); setLastCall('start')
    const r = await callWorkflow<StartReply>('interview-questions', {
      role_title: roleTitle, track_key: track || null, application_id: app?.id ?? null,
      question_count: count, seconds_per_answer: secs,
    })
    setBusy(false)
    allowance.refresh()
    if (!r.ok) { setFailure(r.code === 'bad_input' ? { ...r, message: BAD_INPUT, retryable: false } : r); return }
    const qs = (r.data.questions || []).filter((x) => typeof x === 'string' && x.trim())
    if (!r.data.session_id || !qs.length) { setFailure({ ok: false, code: 'ai_unavailable', message: 'Our AI is having a moment. Your work is saved; please try again.', retryable: true }); return }
    setSessionId(r.data.session_id); setQuestions(qs); setTotal(qs.length); setScores([]); setSummary(null)
    roleRef.current = roleTitle
    showQuestion(0, qs[0], qs.length)
  }

  async function submit(timeUp = false) {
    if (!q) return
    if (!pending.current) {
      const taken = Math.min(secs, Math.round((Date.now() - startedAt.current) / 1000))
      pending.current = { text: answer.trim() || null, taken }
    }
    if (!timeUp && !pending.current.text) { pending.current = null; return }
    setTiming(false); setBusy(true); setFailure(null); setLastCall('answer')
    const r = await callWorkflow<AnswerReply>('interview-grading', {
      action: 'answer', session_id: sessionId, question_index: q.index, question: q.text,
      answer_text: pending.current.text, seconds_taken: pending.current.taken,
    })
    setBusy(false)
    if (!r.ok) { setFailure(r.code === 'bad_input' ? { ...r, message: BAD_INPUT, retryable: false } : r); return }
    pending.current = null
    setResult(r.data)
    setScores((s) => [...s, Number(r.data.score)])
    if (r.data.summary) { setSummary(r.data.summary); void loadLists() }
  }

  async function end() {
    setConfirmEnd(false)
    voice.finish()
    if (sessionId && !summary) void callWorkflow('interview-grading', { action: 'abandon', session_id: sessionId })
    reset()
    void loadLists()
  }
  function reset() {
    setSessionId(''); setQuestions([]); setQ(null); setResult(null); setSummary(null); setTiming(false); setFailure(null)
    setAnswer(''); setScores([]); pending.current = null; startedAt.current = 0
    setReview(false); setVoiceNote(''); setQMode('type')
  }

  const allow = allowanceText(allowance, 'sessions')
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`

  // ---------- Summary
  if (summary) {
    return (
      <div className="stack-m">
        <section className="card stack-m">
          <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <BaraPose pose="offer" size={90} />
            <div className="stack-s" style={{ flex: 1, minWidth: 200 }}>
              <h3 style={{ margin: 0 }}>Session complete</h3>
              <span className="iv-score"><b className="num">{Number(summary.overall_score).toFixed(1)}</b> / 10 overall</span>
            </div>
          </div>
          <SummaryLists s={summary} />
          <div className="row" style={{ gap: 8 }}><button type="button" className="btn pri" onClick={reset}>Practise again</button></div>
        </section>
        {result && <section className="card stack-s"><b className="small">Your last answer</b><Feedback r={result} /></section>}
        <PastSessions past={past} />
      </div>
    )
  }

  // ---------- Running
  if (sessionId && q) {
    const urgent = timing && left <= 15
    return (
      <div className="stack-m">
        <section className="card stack-m iv-run" aria-live="polite">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="small muted">Question {q.index + 1} of {total}</span>
            <span className={`iv-timer num${urgent ? ' urgent' : ''}`} role="timer" aria-label={`${left} seconds left`}>{result ? 'Done' : mm}</span>
          </div>
          <div className="iv-progress" aria-hidden="true"><i style={{ width: `${(100 * (q.index + (result ? 1 : 0))) / total}%` }} /></div>
          <h3 className="iv-q">{q.text}</h3>
          {!result && qMode === 'speak' ? (
            <VoiceAnswer
              voice={voice} review={review} busy={busy} answer={answer} setAnswer={setAnswer}
              onDone={doneSpeaking} onSubmit={submitSpoken}
            />
          ) : !result ? (
            <>
              {voiceNote && <p className="small" role="alert" style={{ margin: 0 }}>{voiceNote}</p>}
              <label className="sr-only" htmlFor="iv-answer">Your answer</label>
              <textarea id="iv-answer" className="inp" rows={8} value={answer} onChange={(e) => setAnswer(e.target.value)} disabled={busy || !timing} placeholder="Type your answer as you’d say it…" autoFocus />
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn pri" onClick={() => void submit(false)} disabled={busy || !answer.trim()}>{busy ? <><span className="spinner" /> Scoring…</> : 'Submit answer'}</button>
                {!timing && !busy && failure && <span className="small muted" style={{ alignSelf: 'center' }}>Time’s up. Your answer was kept.</span>}
              </div>
            </>
          ) : (
            <>
              <Feedback r={result} />
              {!result.done && questions[q.index + 1] && (
                <div><button type="button" className="btn pri" onClick={() => showQuestion(q.index + 1, questions[q.index + 1])}>Next question →</button></div>
              )}
            </>
          )}
          {failure && <ErrorNotice failure={failure} onRetry={() => void (lastCall === 'start' ? start() : submit(true))} retrying={busy} />}
          <div className="iv-end">
            {!confirmEnd ? (
              <button type="button" className="btn ghost sm" onClick={() => setConfirmEnd(true)} disabled={busy}>End session</button>
            ) : (
              <div className="row small" role="alert" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span>End now? This session won’t get a summary.</span>
                <button type="button" className="btn sm cor" onClick={() => void end()}>End session</button>
                <button type="button" className="btn ghost sm" onClick={() => setConfirmEnd(false)}>Keep going</button>
              </div>
            )}
          </div>
        </section>
        {scores.length > 0 && <p className="small muted" style={{ margin: 0 }}>Scores so far: {scores.map((s) => s.toFixed(1)).join(' · ')}</p>}
      </div>
    )
  }

  // ---------- Setup
  return (
    <div className="tool-grid">
      <section className="card stack-m">
        <h3 style={{ margin: 0 }}>Set up your interview</h3>
        {apps.length > 0 && (
          <label className="field"><span className="label">Practise for an application on your tracker</span>
            <select className="inp" value={appId} onChange={(e) => { setAppId(e.target.value); setSetupError('') }}>
              <option value="">Something else (type it below)</option>
              {apps.map((a) => <option key={a.id} value={a.id}>{a.title} · {a.organisation}</option>)}
            </select>
          </label>
        )}
        {!appId && (
          <label className="field"><span className="label">Role</span>
            <input className="inp" value={role} onChange={(e) => { setRole(e.target.value); setSetupError('') }} placeholder="e.g. Finance Management Trainee" />
          </label>
        )}
        {tracks.length > 0 && (
          <label className="field"><span className="label">Career track (optional)</span>
            <select className="inp" value={track} onChange={(e) => setTrack(e.target.value)}>
              <option value="">Any</option>
              {tracks.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
            </select>
          </label>
        )}
        <div className="tracker-form-grid">
          <fieldset className="field iv-choice"><legend className="label">Questions</legend>
            <div className="seg">{COUNTS.map((c) => <button key={c} type="button" className={count === c ? 'on' : ''} aria-pressed={count === c} onClick={() => setCount(c)}>{c}</button>)}</div>
          </fieldset>
          <fieldset className="field iv-choice"><legend className="label">Time per answer</legend>
            <div className="seg">{TIMES.map((t) => <button key={t.s} type="button" className={secs === t.s ? 'on' : ''} aria-pressed={secs === t.s} onClick={() => setSecs(t.s)}>{t.l}</button>)}</div>
          </fieldset>
        </div>
        {canSpeak && (
          <fieldset className="field iv-choice" style={{ marginTop: 4 }}><legend className="label">Answer by</legend>
            <div className="seg">
              <button type="button" className={answerBy === 'type' ? 'on' : ''} aria-pressed={answerBy === 'type'} onClick={() => setAnswerBy('type')}>Typing</button>
              <button type="button" className={answerBy === 'speak' ? 'on' : ''} aria-pressed={answerBy === 'speak'} onClick={() => setAnswerBy('speak')}>Speaking</button>
            </div>
            {answerBy === 'speak' && (
              <span className="small muted">Bara reads each question aloud and listens. You check the words we heard before they’re scored. Your browser will ask to use your microphone.</span>
            )}
          </fieldset>
        )}
        {setupError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{setupError}</span>}
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn pri" onClick={() => void start()} disabled={busy || allowance.left === 0}>{busy ? <><span className="spinner" /> Preparing questions…</> : 'Start interview'}</button>
          {allow && <span className="small muted">{allow}</span>}
        </div>
        {failure && <ErrorNotice failure={failure} onRetry={() => void start()} retrying={busy} onDismiss={() => setFailure(null)} />}
      </section>
      <aside className="tool-side stack-m">
        <div className="card flat stack-s">
          <b>Tips</b>
          <ul className="small tool-steps">
            <li>Find a quiet spot: the timer starts as soon as each question appears.</li>
            <li>Use STAR: Situation, Task, Action, Result.</li>
            <li>Name real numbers and outcomes from your experience.</li>
          </ul>
        </div>
        <PastSessions past={past} />
      </aside>
    </div>
  )
}

type Voice = ReturnType<typeof useVoiceInterviewer>
function VoiceAnswer({ voice, review, busy, answer, setAnswer, onDone, onSubmit }: {
  voice: Voice; review: boolean; busy: boolean; answer: string; setAnswer: (v: string) => void; onDone: () => void; onSubmit: () => void
}) {
  const bara: InterviewerState = review || voice.state !== 'live' ? 'idle' : voice.talking ? 'speaking' : 'listening'
  const status = voice.state === 'connecting' ? 'Connecting…' : voice.talking ? 'Bara is asking' : 'Listening'
  return (
    <div className="iv-voice">
      <BaraInterviewer state={bara} level={voice.level} size={230} />
      <div className="stack-s">
        {!review ? (
          <>
            <span className={`iv-voice-status${voice.state === 'live' ? (voice.talking ? ' talk' : ' on') : ''}`} aria-live="polite"><i aria-hidden="true" />{status}</span>
            <div className="iv-heard" aria-live="polite" aria-label="What we heard so far">
              {voice.heard || voice.interim
                ? <>{voice.heard} <span className="interim">{voice.interim}</span></>
                : <span className="empty">Your words will appear here as you speak.</span>}
            </div>
            <div><button type="button" className="btn pri" onClick={onDone} disabled={voice.state === 'connecting'}>Done answering</button></div>
          </>
        ) : (
          <>
            <label className="small" htmlFor="iv-answer">Check what we heard. Fix any names or numbers, then submit.</label>
            <textarea id="iv-answer" className="inp" rows={6} maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} disabled={busy} autoFocus />
            <div><button type="button" className="btn pri" onClick={onSubmit} disabled={busy}>{busy ? <><span className="spinner" /> Scoring…</> : 'Submit answer'}</button></div>
          </>
        )}
      </div>
    </div>
  )
}

function Feedback({ r }: { r: AnswerReply }) {
  return (
    <div className="iv-feedback stack-s">
      <span className="iv-score"><b className="num">{Number(r.score).toFixed(1)}</b> / 10</span>
      <p style={{ margin: 0 }}>{r.feedback}</p>
      {r.rubric_scores && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {Object.entries(r.rubric_scores).map(([k, v]) => <span key={k} className="chip line" style={{ fontSize: 12 }}>{k[0].toUpperCase() + k.slice(1)} {v}/5</span>)}
        </div>
      )}
    </div>
  )
}

function SummaryLists({ s }: { s: Summary }) {
  const block = (title: string, items: string[]) => items?.length ? (
    <div className="stack-s"><b className="small">{title}</b><ul className="small tool-steps">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>
  ) : null
  return <div className="iv-summary">{block('What went well', s.strengths)}{block('What to improve', s.improve)}{block('Next steps', s.next_steps)}</div>
}

function PastSessions({ past }: { past: Past[] }) {
  const [open, setOpen] = useState<string>('')
  const [answers, setAnswers] = useState<Record<string, PastAnswer[]>>({})
  async function toggle(id: string) {
    setOpen((o) => (o === id ? '' : id))
    if (answers[id] || !supabase) return
    const { data, error } = await supabase.from('interview_answers').select('question_index, question, answer_text, score, feedback').eq('session_id', id).order('question_index')
    if (error) { console.error('Loading answers failed', error); return }
    setAnswers((a) => ({ ...a, [id]: data as PastAnswer[] }))
  }
  if (!past.length) return null
  return (
    <div className="card flat stack-s">
      <b>Past sessions</b>
      <ul className="cv-versions">
        {past.map((p) => (
          <li key={p.id} className="stack-s">
            <button type="button" className="linkish" onClick={() => void toggle(p.id)} aria-expanded={open === p.id}>
              {p.role_title || 'Interview'}
            </button>
            <span className="small muted">
              {new Date(p.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {p.status === 'completed' && p.overall_score !== null ? `${Number(p.overall_score).toFixed(1)} / 10` : p.status === 'abandoned' ? 'ended early' : 'not finished'}
            </span>
            {open === p.id && (
              <div className="stack-s small">
                {p.summary && <SummaryLists s={p.summary} />}
                {(answers[p.id] || []).map((a) => (
                  <div key={a.question_index} className="iv-past">
                    <b>Q{a.question_index + 1}. {a.question}</b>
                    <span className="muted">{a.answer_text || '(no answer)'}</span>
                    {a.score !== null && <span>{Number(a.score).toFixed(1)}/10 · {a.feedback}</span>}
                  </div>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
