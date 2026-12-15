// "Check my fit" on the Matches page: the student pastes a job link or the job text, n8n reads it and says how well they fit.
// Calls n8n `job-fit-check` with { url } or { text } (45 s timeout, usually 10-20 s). Writes: applications (Save to tracker).
// Input errors (bad_url, bad_input, import_failed) use job-specific wording; the LinkedIn-import messages in callWorkflow are not used here.
// None of the input errors use up a check; only finished checks count.
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { callWorkflow, type WorkflowFailure } from '../lib/callWorkflow'
import { addApplication, TRACKER_FULL } from '../lib/tracker'
import ErrorNotice from './ErrorNotice'
import { useUnsavedWork } from '../lib/unsavedWork'

type Verdict = 'good_fit' | 'possible_fit' | 'not_eligible' | 'not_a_job'
type Obj = Record<string, unknown>
type Reply = {
  verdict?: Verdict
  fit_score?: number | null
  job?: { title?: string | null; organisation?: string | null; city?: string | null; deadline?: string | null; apply_url?: string | null } | null
  rules?: Obj[]
  requirements?: Obj[]
  why_you_fit?: string | null
  what_you_are_missing?: string | null
  tip?: string | null
  check_id?: string | null
}

const VERDICT: Record<Verdict, { label: string; chip: string }> = {
  good_fit: { label: 'Good fit', chip: 'mint' },
  possible_fit: { label: 'Possible fit', chip: 'gold' },
  not_eligible: { label: 'You don’t meet a rule', chip: 'coral' },
  not_a_job: { label: 'This doesn’t look like a job post', chip: 'line' },
}

const MSG = {
  paste_text: 'We can’t read LinkedIn or social media links. Open the post, copy all its text and paste it here.',
  not_a_link: 'That doesn’t look like a web link. Paste the job text instead.',
  import_failed: 'We couldn’t read that page (it may need a sign-in). Copy the job text and paste it here.',
  text_too_short: 'Paste the whole job post: at least a few sentences.',
  nothing_sent: 'Paste a link or the job text first.',
  profile_empty: 'Finish your profile first, so we have something to compare.',
}

// Which words to show for a failure from job-fit-check. Returns null for failures that use the shared notice (limit, AI down, signed out).
function inputMessage(f: WorkflowFailure): string | null {
  if (f.code === 'bad_url') return f.hint === 'not_a_link' ? MSG.not_a_link : MSG.paste_text
  if (f.code === 'import_failed') return MSG.import_failed
  if (f.code === 'bad_input') return f.hint === 'nothing_sent' ? MSG.nothing_sent : MSG.text_too_short
  return null
}

const pct = (n: unknown): number | null => {
  const v = Number(n)
  if (n === null || n === undefined || Number.isNaN(v)) return null
  return Math.max(0, Math.min(100, Math.round(v <= 1 ? v * 100 : v)))
}
const str = (...v: unknown[]): string => { for (const x of v) if (typeof x === 'string' && x.trim()) return x.trim(); return '' }
// rule status: 'meets' | 'does_not_meet' | 'unknown' (also accepts true / false / null)
function ruleState(r: Obj): 'meets' | 'does_not_meet' | 'unknown' {
  const raw = r.status ?? r.result ?? r.outcome ?? r.state ?? r.verdict ?? r.meets
  if (raw === true || raw === 'meets') return 'meets'
  if (raw === false || raw === 'does_not_meet') return 'does_not_meet'
  return 'unknown'
}
function has(r: Obj): 'yes' | 'no' | 'unclear' {
  const raw = r.student_has
  if (raw === true || raw === 'yes') return 'yes'
  if (raw === false || raw === 'no') return 'no'
  return 'unclear'
}
// A rule's `rule` is a short key (cgpa, gender, ...), not words. The line shows the note; the key is only turned into a label when there is no note.
const RULE_LABEL: Record<string, string> = {
  cgpa: 'CGPA', degree: 'Degree', degree_level: 'Degree level', field: 'Field of study', graduation_year: 'Graduation year',
  gender: 'Gender', nationality: 'Nationality', age: 'Age', city: 'City', experience: 'Experience', language: 'Language',
}
// True when the post's deadline (YYYY-MM-DD) is before today in Pakistan time. Decided here, not by the model, so the label is always certain (the model is also given today's date).
const todayPK = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())
const deadlinePassed = (d: string) => /^\d{4}-\d{2}-\d{2}/.test(d) && d.slice(0, 10) < todayPK()
const ruleKey = (r: Obj) => str(r.rule).toLowerCase()
const ruleLabel = (r: Obj) => { const k = ruleKey(r); return RULE_LABEL[k] ?? (k ? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '') }
const MARK = { meets: '✓', does_not_meet: '✗', unknown: '?', yes: '✓', no: '✗', unclear: '?' } as const
const MARK_LABEL = { meets: 'You meet this', does_not_meet: 'You don’t meet this', unknown: 'Can’t tell yet', yes: 'You have this', no: 'You don’t have this', unclear: 'Unclear' } as const

export default function CheckMyFit({ plan }: { plan: string | null | undefined }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [reply, setReply] = useState<Reply | null>(null)
  const [saved, setSaved] = useState<'' | 'saving' | 'done'>('')
  const [saveError, setSaveError] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  useUnsavedWork(value.trim() !== '' && !reply, 'You’ve pasted a job that hasn’t been checked yet.')

  async function check() {
    const input = value.trim()
    setFailure(null); setReply(null); setSaved(''); setSaveError('')
    if (!input) { setFailure({ ok: false, code: 'bad_input', hint: 'nothing_sent', message: MSG.nothing_sent, retryable: false }); box.current?.focus(); return }
    setBusy(true)
    const body = /^https?:\/\/\S+$/i.test(input) ? { url: input } : { text: input }
    const r = await callWorkflow<Reply>('job-fit-check', body, { timeoutMs: 45000 })
    setBusy(false)
    if (r.ok) { setReply(r.data); return }
    setFailure(r)
    // a link we can't read: clear the box so the student can paste the text, and keep the cursor there
    if (r.code === 'bad_url' && r.hint !== 'not_a_link') { setValue(''); requestAnimationFrame(() => box.current?.focus()) } // after the box is enabled again
  }

  async function save() {
    const j = reply?.job
    if (!j) return
    setSaved('saving'); setSaveError('')
    const iso = typeof j.deadline === 'string' && /^\d{4}-\d{2}-\d{2}/.test(j.deadline) ? j.deadline.slice(0, 10) : null
    const r = await addApplication(plan, {
      opportunity_id: null, title: str(j.title) || 'Job opening', organisation: str(j.organisation) || 'Not stated',
      apply_url: str(j.apply_url) || null, deadline: iso, status: 'saved', notes: 'From Check my fit',
    })
    if (r.ok) { setSaved('done'); return }
    setSaved('')
    setSaveError(r.reason === 'full' ? TRACKER_FULL : 'We couldn’t save that. Please try again.')
  }

  const msg = failure ? inputMessage(failure) : null
  const verdict = reply?.verdict && VERDICT[reply.verdict] ? reply.verdict : null
  const s = pct(reply?.fit_score)
  // A post whose deadline has passed gets no Apply button and can't be saved to the tracker (decided here, in Pakistan time).
  const closed = !!str(reply?.job?.deadline) && deadlinePassed(str(reply?.job?.deadline))

  return (
    <section className="card stack-s check-fit" aria-labelledby="cmf-h" style={{ marginBottom: 16 }}>
      <div>
        <h2 id="cmf-h" style={{ fontSize: 20, margin: 0 }}>Check my fit</h2>
        <p className="muted small" style={{ margin: '2px 0 0' }}>Found a job somewhere else? Paste it and we’ll tell you how well you match.</p>
      </div>
      <label className="sr-only" htmlFor="cmf-box">Job link or job post</label>
      <textarea
        id="cmf-box" ref={box} className="inp" rows={4} value={value} disabled={busy}
        onChange={(e) => setValue(e.target.value)} placeholder="Paste a job link, or the whole job post"
        aria-describedby={msg ? 'cmf-err' : undefined} aria-invalid={msg ? true : undefined}
      />
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="btn pri" onClick={() => void check()} disabled={busy}>
          {busy ? <><span className="spinner" /> Checking…</> : 'Check my fit'}
        </button>
        <span className="small muted" style={{ flex: '1 1 260px' }}>
          We compare the post with your profile. Gender, nationality and age rules are checked privately in our database and are never sent to the AI.
        </span>
      </div>

      {busy && <div className="okbox row small" role="status"><span className="spinner" />Reading the post and checking it against your profile…</div>}

      {failure && msg && (
        <p id="cmf-err" className="small" role="alert" style={{ margin: 0, color: 'var(--coral-d)' }}>{msg}</p>
      )}
      {failure && failure.code === 'profile_empty' && (
        <div className="card tint row between" role="alert" style={{ flexWrap: 'wrap', gap: 12 }}>
          <span><b>{MSG.profile_empty}</b></span>
          <Link className="btn pri sm" to="/onboarding">Finish setting up</Link>
        </div>
      )}
      {failure && !msg && failure.code !== 'profile_empty' && (
        <ErrorNotice failure={failure} onRetry={() => void check()} retrying={busy} onDismiss={() => setFailure(null)} />
      )}

      {reply && !verdict && (
        <p className="small muted" role="status" style={{ margin: 0 }}>We couldn’t read a result from that. Please try again.</p>
      )}

      {reply && verdict && (
        <div className="stack-s cmf-result" role="region" aria-label="Your fit for this job" aria-live="polite">
          <div className="row between" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className={`chip ${VERDICT[verdict].chip}`}>{VERDICT[verdict].label}</span>
            {verdict !== 'not_a_job' && s !== null && (
              <div className="fit" aria-label={`Fit score ${s} out of 100`}>
                <b className="num">{s}</b><span className="small muted">fit</span>
                <span className="fit-bar" aria-hidden="true"><i style={{ width: `${s}%` }} /></span>
              </div>
            )}
          </div>

          {verdict !== 'not_a_job' && (<>
            {reply.job && (
              <div style={{ display: 'grid', gap: 2 }}>
                <h3 style={{ margin: 0, overflowWrap: 'anywhere' }}>{str(reply.job.title) || 'Job opening'}</h3>
                <span className="muted">{[str(reply.job.organisation), str(reply.job.city)].filter(Boolean).join(', ')}</span>
                {str(reply.job.deadline) && (
                  <span className="small">
                    Deadline: {str(reply.job.deadline)}
                    {deadlinePassed(str(reply.job.deadline)) && <> <span className="chip line warn-chip" style={{ fontSize: 11 }}>This deadline has passed</span></>}
                  </span>
                )}
              </div>
            )}

            {Array.isArray(reply.rules) && reply.rules.length > 0 && (
              <div className="stack-s" style={{ gap: 4 }}>
                <b className="small">The rules</b>
                <ul className="cmf-list">
                  {reply.rules.map((r, i) => {
                    const st = ruleState(r)
                    return (
                      <li key={i}>
                        <span className={`cmf-mark ${st}`} role="img" aria-label={MARK_LABEL[st]}>{MARK[st]}</span>
                        <span>
                          {str(r.note) || str(r.text, r.label, r.description) || ruleLabel(r)}
                          {st === 'unknown' && ruleKey(r) === 'cgpa' && <> <Link to="/onboarding?edit=1">Add your CGPA to check</Link></>}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {Array.isArray(reply.requirements) && reply.requirements.length > 0 && (
              <div className="stack-s" style={{ gap: 4 }}>
                <b className="small">What they ask for</b>
                <ul className="cmf-list">
                  {reply.requirements.map((r, i) => {
                    const h = has(r)
                    const quote = str(r.quote)
                    return (
                      <li key={i} title={quote ? `From the post: ${quote}` : undefined}>
                        <span className={`cmf-mark ${h}`} role="img" aria-label={MARK_LABEL[h]}>{MARK[h]}</span>
                        <span>{str(r.text, r.requirement, r.label)}{quote && <span className="sr-only"> (From the post: {quote})</span>}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {reply.why_you_fit && <div className="match-why"><b className="small">Why you fit</b><p style={{ margin: '2px 0 0' }}>{reply.why_you_fit}</p></div>}
            {reply.what_you_are_missing && <div className="match-miss"><b className="small">What you’re missing</b><p style={{ margin: '2px 0 0' }}>{reply.what_you_are_missing}</p></div>}
            {reply.tip && <div className="match-why"><b className="small">Tip</b><p style={{ margin: '2px 0 0' }}>{reply.tip}</p></div>}

            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {str(reply.job?.apply_url) && (closed ? (
                <a className="btn sm" href={str(reply.job?.apply_url)} target="_blank" rel="noopener noreferrer">
                  View post<span className="sr-only"> (opens in a new tab)</span> ↗
                </a>
              ) : (
                <a className="btn pri sm" href={str(reply.job?.apply_url)} target="_blank" rel="noopener noreferrer">
                  Apply<span className="sr-only"> (opens in a new tab)</span> ↗
                </a>
              ))}
              {closed ? (
                <span className="small muted">Applications have closed, so this can’t be saved to your tracker.</span>
              ) : saved === 'done' ? (
                <Link className="chip mint" to="/tracker" style={{ textDecoration: 'none' }}>✓ In your tracker</Link>
              ) : (
                <button type="button" className="btn sm" onClick={() => void save()} disabled={saved === 'saving'}>
                  {saved === 'saving' ? <><span className="spinner" /> Saving…</> : 'Save to tracker'}
                </button>
              )}
            </div>
            {saveError && (
              <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>
                {saveError} {saveError === TRACKER_FULL && <Link to="/pricing">See plans</Link>}
              </span>
            )}
          </>)}
        </div>
      )}
    </section>
  )
}
