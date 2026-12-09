// /interview — Interview practice (Premium, voice only): a mock interview by voice, with a score and feedback
// per answer and a report at the end that the student can download as a PDF.
//  - Setup: a company and round (interview_presets, read with RLS: students see live presets, admins see
//    drafts too) or "Any role" (role, optional career track, 3/5/8 questions, 1/2/3 minutes), plus a
//    "Fluency reminders" switch (on by default).
//  - Before the session is created, the microphone is checked and the voice service loaded
//    (prepareVoice), so a blocked mic doesn't use up one of the month's sessions.
//  - Two n8n workflows (docs/proposed_contracts.md §4):
//      `interview-questions` (start): checks the interview-voice limit, creates the session (preset_id,
//        fluency_feedback) and returns its questions (and the preset's seconds_per_answer).
//      `interview-grading` (answer / abandon): grades one answer; after the last one it writes
//        interview_sessions.report, which this page reads and turns into the PDF (src/lib/interviewReport.ts).
//    n8n writes interview_sessions / interview_answers; the website only reads them.
//  - Each question is one voice call (src/lib/voiceAgent.ts): Bara reads it aloud; the timer and
//    seconds_taken start when he finishes reading. The student answers out loud, checks the text, submits.
//    When the timer runs out, what was heard is sent. If the microphone or call fails, the exact reason
//    is shown with Try again (there is no typing fallback: Eliza's decision, 9 Dec).
// Reads: interview_sessions, interview_answers, interview_presets, applications, career_tracks.
// Webhooks: interview-questions, interview-grading.
import TipsSlideshow from '../../components/TipsSlideshow'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import PremiumGate from '../../components/PremiumGate'
import BaraPose from '../../components/mascot/BaraPose'
import BaraInterviewer, { type InterviewerState } from '../../components/mascot/BaraInterviewer'
import { useVoiceInterviewer, voiceAvailable, prepareVoice, VOICE_PROBLEMS, type VoiceProblem } from '../../lib/voiceAgent'
import { isReport, downloadReportPdf, RATING_LABEL, type InterviewReport } from '../../lib/interviewReport'
import { useAllowance, allowanceText } from '../../lib/useAllowance'

type Rubric = Record<string, number>
type Summary = { overall_score: number; strengths: string[]; improve: string[]; next_steps: string[] }
type StartReply = { session_id: string; questions: string[]; seconds_per_answer?: number }
type Preset = { id: string; company: string; programme: string; round: string; function_key: string; round_label: string; question_count: number; seconds_per_answer: number; status: string; rubric?: string | null }
// Departments: a preset belongs to one function_key ('all' = the same round for every department).
const DEPT_LABELS: Record<string, string> = {
  all: 'General (not department-specific)',
  marketing: 'Marketing / Brand',
  sales: 'Sales / Customer Development',
  finance: 'Finance',
  supply_chain: 'Supply chain',
  operations: 'Operations',
  hr: 'HR',
  people: 'HR',
  tech: 'Technology',
  rnd: 'R&D',
}
const deptLabel = (k: string) => DEPT_LABELS[k] ?? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
// Rounds a student can pick for a company and department: that department's own rounds, plus the
// general round for any round the department has no version of.
function roundsFor(all: Preset[], company: string, dept: string): Preset[] {
  const mine = all.filter((p) => p.company === company)
  if (dept === 'all') return mine.filter((p) => p.function_key === 'all')
  const own = mine.filter((p) => p.function_key === dept)
  const covered = new Set(own.map((p) => p.round))
  return [...own, ...mine.filter((p) => p.function_key === 'all' && !covered.has(p.round))]
}

type AnswerReply = { score: number; feedback: string; rubric_scores?: Rubric; band?: string; summary: Summary | null; done: boolean }
type Past = { id: string; role_title: string | null; status: string; question_count: number; overall_score: number | null; summary: Summary | null; report: unknown; started_at: string }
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
          <p className="muted">A mock interview by voice for the company and round you’re preparing for, with feedback on every answer and a report you can download.</p>
        </div>
      </div>
      <PremiumGate what="Interview practice" points={[
        'Practise out loud: Bara reads each question and listens to your answer',
        'Company rounds (Unilever, Reckitt, P&G, Nestlé, BAT), consulting case interviews, or any role',
        'Feedback on every answer from three AI raters, plus your pace and timing',
        'A report at the end that you can download as a PDF',
      ]}>
        <Simulator />
      </PremiumGate>
    </div>
  )
}

function Simulator() {
  const { session } = useAuth()
  const uid = session?.user.id
  const allowance = useAllowance('interview-voice')
  const [apps, setApps] = useState<{ id: string; title: string; organisation: string }[]>([])
  const [tracks, setTracks] = useState<{ key: string; name: string }[]>([])
  const [past, setPast] = useState<Past[]>([])
  const [presets, setPresets] = useState<Preset[]>([])
  // setup
  const [company, setCompany] = useState('') // '' = Any role
  const [dept, setDept] = useState('') // '' = not picked yet
  const [presetId, setPresetId] = useState('')
  const [fluency, setFluency] = useState(true)
  const [appId, setAppId] = useState('')
  const [role, setRole] = useState('')
  const [track, setTrack] = useState('')
  const [count, setCount] = useState(5)
  const [secs, setSecs] = useState(120)
  const [setupError, setSetupError] = useState('')
  const [micProblem, setMicProblem] = useState<VoiceProblem | null>(null)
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
  const [report, setReport] = useState<InterviewReport | null>(null)
  const [secsNow, setSecsNow] = useState(120) // this session's time per answer (the preset's, or the chosen one)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const startedAt = useRef(0)
  const pending = useRef<{ text: string | null; taken: number } | null>(null)
  // voice
  const voice = useVoiceInterviewer()
  const canSpeak = voiceAvailable()
  const [review, setReview] = useState(false) // spoken answer finished, student is checking the text
  const roleRef = useRef('')

  const loadLists = useCallback(async () => {
    if (!supabase || !uid) return
    const [a, t, p, ps] = await Promise.all([
      supabase.from('applications').select('id, title, organisation').order('created_at', { ascending: false }),
      supabase.from('career_tracks').select('key, name').order('name'),
      supabase.from('interview_sessions').select('id, role_title, status, question_count, overall_score, summary, report, started_at').order('started_at', { ascending: false }).limit(10),
      // No status filter: the database decides (students get live presets, admins also get drafts)
      supabase.from('interview_presets').select('id, company, programme, round, function_key, round_label, question_count, seconds_per_answer, status, rubric').order('company').order('question_count'),
    ])
    if (a.data) setApps(a.data as typeof apps)
    if (t.data) setTracks(t.data as typeof tracks)
    if (p.data) setPast(p.data as Past[])
    if (ps.data) setPresets(ps.data as Preset[])
    if (a.error || t.error || p.error || ps.error) console.error('Loading interview lists failed', a.error || t.error || p.error || ps.error)
  }, [uid])
  useEffect(() => { void loadLists() }, [loadLists])

  // The clock starts when Bara has finished reading the question (or 8 s after the call went live)
  useEffect(() => {
    if (!q || result || review || !voice.readAt || startedAt.current) return
    startedAt.current = voice.readAt
    setLeft(secsNow); setTiming(true)
  }, [voice.readAt])

  // Countdown for the current question
  useEffect(() => {
    if (!timing) return
    const id = window.setInterval(() => {
      const remaining = Math.max(0, secsNow - Math.floor((Date.now() - startedAt.current) / 1000))
      setLeft(remaining)
      if (remaining === 0) { window.clearInterval(id); setTiming(false) }
    }, 250)
    return () => window.clearInterval(id)
  }, [timing, secsNow])

  // Time's up: the call stops and what was heard is sent
  useEffect(() => {
    if (!(q && !timing && left === 0 && !busy && !result && !failure && !review && startedAt.current)) return
    const heard = voice.finish()
    pending.current = { text: heard || null, taken: secsNow }
    setAnswer(heard)
    void submit(true)
  }, [timing, left])

  // The call failed mid-question: stop the clock; the student sees why, with Try again
  useEffect(() => {
    if (voice.state === 'failed' && q && !result && !review) { setTiming(false); startedAt.current = 0 }
  }, [voice.state])

  // Warn before leaving mid-interview
  useEffect(() => {
    if (!sessionId || summary) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [sessionId, summary])

  function showQuestion(index: number, text: string, n = total, s = secsNow) {
    setQ({ index, text })
    setAnswer('')
    setResult(null)
    setReview(false)
    startedAt.current = 0 // set when Bara finishes reading
    setLeft(s); setTiming(false)
    void voice.ask({ question: text, number: index + 1, total: n, role: roleRef.current })
  }
  function retryQuestion() { if (q) showQuestion(q.index, q.text) }

  // The student says they're done. Stop the call and let them check the text before it's scored.
  function doneSpeaking() {
    const heard = voice.finish()
    const taken = startedAt.current ? Math.min(secsNow, Math.round((Date.now() - startedAt.current) / 1000)) : 0
    pending.current = { text: heard || null, taken }
    setAnswer(heard); setTiming(false); setReview(true)
  }
  function submitSpoken() {
    pending.current = { text: answer.trim() || null, taken: pending.current?.taken ?? secsNow }
    void submit(true) // true: an empty answer is allowed (graded as no answer)
  }

  const preset = presets.find((p) => p.id === presetId) || null
  const companyDepts = [...new Set(presets.filter((p) => p.company === company).map((p) => p.function_key))]
    .sort((a, b) => (a === 'all' ? -1 : b === 'all' ? 1 : deptLabel(a).localeCompare(deptLabel(b))))
  const effDept = companyDepts.length === 1 ? companyDepts[0] : companyDepts.includes(dept) ? dept : ''
  const roundOptions = company && effDept ? roundsFor(presets, company, effDept) : []

  async function start() {
    const app = apps.find((a) => a.id === appId)
    const roleTitle = preset ? `${preset.programme} at ${preset.company}${preset.function_key !== 'all' ? ` (${deptLabel(preset.function_key)})` : ''}` : app ? `${app.title} at ${app.organisation}` : role.trim()
    if (company && !preset) { setSetupError(companyDepts.length > 1 && !effDept ? 'Pick a department and a round for this company.' : 'Pick a round for this company.'); return }
    if (!roleTitle) { setSetupError('Pick an application or type the role you’re practising for.'); return }
    setSetupError(''); setFailure(null); setMicProblem(null); setBusy(true); setLastCall('start')
    // Microphone and voice service first: nothing is created (or counted) if they aren't ready
    const problem = await prepareVoice()
    if (problem) { setBusy(false); setMicProblem(problem); return }
    const r = await callWorkflow<StartReply>('interview-questions', {
      role_title: roleTitle, track_key: preset ? null : track || null, application_id: preset ? null : app?.id ?? null,
      question_count: preset ? preset.question_count : count, seconds_per_answer: preset ? preset.seconds_per_answer : secs,
      preset_id: preset?.id ?? null, fluency_feedback: fluency,
    })
    setBusy(false)
    allowance.refresh()
    if (!r.ok) { setFailure(r.code === 'bad_input' ? { ...r, message: BAD_INPUT, retryable: false } : r); return }
    const qs = (r.data.questions || []).filter((x) => typeof x === 'string' && x.trim())
    if (!r.data.session_id || !qs.length) { setFailure({ ok: false, code: 'ai_unavailable', message: 'Our AI is having a moment. Your work is saved; please try again.', retryable: true }); return }
    const s = Number(r.data.seconds_per_answer) || (preset ? preset.seconds_per_answer : secs)
    setSessionId(r.data.session_id); setQuestions(qs); setTotal(qs.length); setScores([]); setSummary(null); setReport(null); setSecsNow(s)
    roleRef.current = roleTitle
    showQuestion(0, qs[0], qs.length, s)
  }

  async function submit(timeUp = false) {
    if (!q) return
    if (!pending.current) {
      const taken = startedAt.current ? Math.min(secsNow, Math.round((Date.now() - startedAt.current) / 1000)) : 0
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
    if (r.data.done || r.data.summary) {
      // The report is written by interview-grading after the last answer
      if (supabase) {
        const { data, error } = await supabase.from('interview_sessions').select('report').eq('id', sessionId).maybeSingle()
        if (error) console.error('Loading the report failed', error)
        const rep = (data as { report?: unknown } | null)?.report
        if (isReport(rep)) setReport(rep)
      }
      setSummary(r.data.summary || { overall_score: Number(r.data.score), strengths: [], improve: [], next_steps: [] })
      void loadLists()
    }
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
    setReview(false); setReport(null)
  }

  const allow = allowanceText(allowance, 'voice interviews')
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`

  // ---------- Summary
  if (summary) {
    return (
      <div className="stack-m">
        <section className="card stack-m">
          <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <BaraPose pose="offer" size={90} />
            <div className="stack-s" style={{ flex: 1, minWidth: 200 }}>
              <h3 style={{ margin: 0 }}>{report ? report.band : 'Session complete'}</h3>
              <span className="iv-score"><b className="num">{Number(report ? report.overall_score : summary.overall_score).toFixed(1)}</b> / 10 overall</span>
            </div>
          </div>
          {report ? <ReportView r={report} /> : <SummaryLists s={summary} />}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {report && <button type="button" className="btn pri" onClick={() => void downloadReportPdf(report)}>Download report (PDF)</button>}
            <button type="button" className={`btn${report ? '' : ' pri'}`} onClick={reset}>Practise again</button>
          </div>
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
            <span className="small muted">{preset?.rubric === 'case' ? 'Part' : 'Question'} {q.index + 1} of {total}</span>
            <span className={`iv-timer num${urgent ? ' urgent' : ''}`} role="timer" aria-label={`${left} seconds left`}>{result ? 'Done' : review ? 'Stopped' : mm}</span>
          </div>
          <div className="iv-progress" aria-hidden="true"><i style={{ width: `${(100 * (q.index + (result ? 1 : 0))) / total}%` }} /></div>
          <QuestionText text={q.text} />
          {!result ? (
            <VoiceAnswer
              voice={voice} review={review} busy={busy} answer={answer} setAnswer={setAnswer}
              onDone={doneSpeaking} onSubmit={submitSpoken} onRetry={retryQuestion}
            />
          ) : (
            <>
              <Feedback r={result} />
              {!result.done && questions[q.index + 1] && (
                <div><button type="button" className="btn pri" onClick={() => showQuestion(q.index + 1, questions[q.index + 1])}>Next question</button></div>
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
        {scores.length > 0 && <p className="small muted" style={{ margin: 0 }}>Scores so far: {scores.map((s) => s.toFixed(1)).join(', ')}</p>}
      </div>
    )
  }

  // ---------- Setup
  return (
    <div className="tool-grid">
      <section className="card stack-m">
        <h3 style={{ margin: 0 }}>Set up your interview</h3>
        {!canSpeak && <p className="small" role="alert" style={{ margin: 0 }}>{VOICE_PROBLEMS.unavailable}</p>}
        <label className="field"><span className="label">Company</span>
          <select className="inp" value={company} onChange={(e) => { setCompany(e.target.value); setDept(''); setPresetId(''); setSetupError('') }}>
            <option value="">Any role (you choose the role)</option>
            {[
              ['Company interviews', presets.filter((p) => p.rubric !== 'case')],
              ['Consulting: case interviews', presets.filter((p) => p.rubric === 'case')],
            ].map(([label, list]) => (list as Preset[]).length > 0 && (
              <optgroup key={label as string} label={label as string}>
                {[...new Set((list as Preset[]).map((p) => p.company))].map((c) => <option key={c} value={c}>{c}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {company ? (
          <>
            {companyDepts.length > 1 && (
              <label className="field"><span className="label">Department you are applying to</span>
                <select className="inp" value={effDept} onChange={(e) => { setDept(e.target.value); setPresetId(''); setSetupError('') }}>
                  <option value="">Pick a department</option>
                  {companyDepts.map((k) => <option key={k} value={k}>{deptLabel(k)}</option>)}
                </select>
                <span className="small muted">Rounds can differ by department, so pick yours. Not sure? Choose General.</span>
              </label>
            )}
            {effDept && (
              <label className="field"><span className="label">Round</span>
                <select className="inp" value={presetId} onChange={(e) => { setPresetId(e.target.value); setSetupError('') }}>
                  <option value="">Pick a round</option>
                  {roundOptions.map((p) => (
                    <option key={p.id} value={p.id}>{p.round_label}{p.status !== 'live' ? ' (draft, admins only)' : ''}</option>
                  ))}
                </select>
              </label>
            )}
            {preset && (preset.rubric === 'case' ? (
              <p className="small muted" style={{ margin: 0 }}>
                {preset.programme}{preset.function_key !== 'all' ? `, ${deptLabel(preset.function_key)}` : ''}. One business case in {preset.question_count} parts, up to {Math.round(preset.seconds_per_answer / 60 * 10) / 10} minutes each.
                Bara reads the facts and figures for each part first, so keep a pen and paper ready. On the first part, take a moment to plan your structure before you start.
              </p>
            ) : (
              <p className="small muted" style={{ margin: 0 }}>
                {preset.programme}{preset.function_key !== 'all' ? `, ${deptLabel(preset.function_key)}` : ''}. {preset.question_count} questions, {Math.round(preset.seconds_per_answer / 60 * 10) / 10} minutes per answer, as in this round.
              </p>
            ))}
          </>
        ) : (
          <>
            {apps.length > 0 && (
              <label className="field"><span className="label">Practise for an application on your tracker</span>
                <select className="inp" value={appId} onChange={(e) => { setAppId(e.target.value); setSetupError('') }}>
                  <option value="">Something else (type it below)</option>
                  {apps.map((a) => <option key={a.id} value={a.id}>{a.title} at {a.organisation}</option>)}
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
          </>
        )}
        <div className="switch-row" style={{ alignItems: 'flex-start' }}>
          <button type="button" role="switch" aria-checked={fluency} aria-labelledby="iv-fluency" className={`switch${fluency ? ' on' : ''}`} onClick={() => setFluency((f) => !f)}><span className="knob" /></button>
          <span style={{ display: 'grid', gap: 2 }}>
            <b id="iv-fluency" className="small">Fluency reminders</b>
            <span className="small muted">A gentle tip if you often say “umm” or “uh”. Turn off to skip these.</span>
          </span>
        </div>
        {setupError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{setupError}</span>}
        {micProblem && <p className="small iv-mic-problem" role="alert" style={{ margin: 0 }}>{VOICE_PROBLEMS[micProblem]}</p>}
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn pri" onClick={() => void start()} disabled={busy || allowance.left === 0 || !canSpeak}>{busy ? <><span className="spinner" /> Getting ready…</> : micProblem ? 'Try again' : 'Start interview'}</button>
          {allow && <span className="small muted">{allow}</span>}
        </div>
        {failure && <ErrorNotice failure={failure} onRetry={() => void start()} retrying={busy} onDismiss={() => setFailure(null)} />}
      </section>
      <aside className="tool-side stack-m">
        <TipsSlideshow />
        <PastSessions past={past} />
      </aside>
    </div>
  )
}

// A case part arrives as "<exhibit>\n\n<question>": the facts are shown as a paragraph, the question as the heading
function QuestionText({ text }: { text: string }) {
  const parts = text.split('\n\n')
  const question = parts.pop() || text
  return (
    <div className="stack-s">
      {parts.length > 0 && <p className="iv-exhibit">{parts.join('\n\n')}</p>}
      <h3 className="iv-q">{question}</h3>
    </div>
  )
}

type Voice = ReturnType<typeof useVoiceInterviewer>
function VoiceAnswer({ voice, review, busy, answer, setAnswer, onDone, onSubmit, onRetry }: {
  voice: Voice; review: boolean; busy: boolean; answer: string; setAnswer: (v: string) => void; onDone: () => void; onSubmit: () => void; onRetry: () => void
}) {
  const bara: InterviewerState = review || voice.state !== 'live' ? 'idle' : voice.talking ? 'speaking' : 'listening'
  const status = voice.state === 'connecting' ? 'Connecting…' : voice.talking ? 'Bara is asking' : 'Listening'
  if (voice.state === 'failed' && !review) {
    return (
      <div className="iv-voice">
        <BaraInterviewer state="idle" size={230} />
        <div className="stack-s">
          <p className="small iv-mic-problem" role="alert" style={{ margin: 0 }}>{VOICE_PROBLEMS[voice.problem ?? 'call']}</p>
          <div><button type="button" className="btn pri" onClick={onRetry}>Try again</button></div>
        </div>
      </div>
    )
  }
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

function ReportView({ r }: { r: InterviewReport }) {
  const block = (title: string, items: string[]) => items?.length ? (
    <div className="stack-s"><b className="small">{title}</b><ul className="small tool-steps">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>
  ) : null
  return (
    <div className="stack-m iv-report">
      {r.headline && <p style={{ margin: 0 }}>{r.headline}</p>}
      {r.behaviours.length > 0 && (
        <div className="stack-s">
          <b className="small">{r.company ? `${r.company}’s framework` : 'Behaviours'}</b>
          <ul className="iv-behaviours">
            {r.behaviours.map((b) => <li key={b.key}><span>{b.name}</span><span className={`iv-rating ${b.rating}`}>{RATING_LABEL[b.rating]}</span></li>)}
          </ul>
        </div>
      )}
      <div className="stack-s">
        <b className="small">Delivery</b>
        <p className="small" style={{ margin: 0 }}>{r.delivery.note}{r.delivery.avg_wpm ? ` About ${Math.round(r.delivery.avg_wpm)} words a minute.` : ''} {r.delivery.on_time} of {r.delivery.answers} answers finished within the time.</p>
        {r.fluency_tip && <p className="small" style={{ margin: 0 }}>{r.fluency_tip}</p>}
      </div>
      <div className="iv-summary">{block('What went well', r.strengths)}{block('What to work on', r.improve)}{block('Next steps', r.next_steps)}</div>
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
      <ul className="cv-versions iv-past-list">
        {past.map((p) => (
          <li key={p.id} className="stack-s">
            <button type="button" className="linkish" onClick={() => void toggle(p.id)} aria-expanded={open === p.id}>
              {p.role_title || 'Interview'}
            </button>
            <span className="small muted">
              {new Date(p.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: {p.status === 'completed' && p.overall_score !== null ? `${Number(p.overall_score).toFixed(1)} / 10` : p.status === 'abandoned' ? 'ended early' : 'not finished'}
            </span>
            {isReport(p.report) && (
              <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => void downloadReportPdf(p.report as InterviewReport, new Date(p.started_at))}>Download report (PDF)</button>
            )}
            {open === p.id && (
              <div className="stack-s small">
                {p.summary && <SummaryLists s={p.summary} />}
                {(answers[p.id] || []).map((a) => (
                  <div key={a.question_index} className="iv-past">
                    <b>Q{a.question_index + 1}. {a.question}</b>
                    <span className="muted">{a.answer_text || '(no answer)'}</span>
                    {a.score !== null && <span>{Number(a.score).toFixed(1)}/10. {a.feedback}</span>}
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
