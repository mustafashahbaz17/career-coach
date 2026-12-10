// Outfit & Photo Check (Pro and Premium). One component, used both in the pop-up on the Dashboard and on the page /look-check.
//  1. Pick: "Interview outfit" or "LinkedIn photo".   2. Details (outfit only).   3. Photo: upload or camera, with the privacy line
//  always visible and a tick box.   4. A kind, checklist-style result (what's working first, small things to polish after).
// Webhook: outfit-check (90 s timeout). Contract: docs/outfit_check_frontend_contract.md.
// PRIVACY: the photo lives only in this component's state. It is never written to localStorage, the URL or a log, the camera is
// stopped as soon as a frame is taken (or the panel closes), and the photo is dropped from state once a check succeeds.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { callWorkflow, type WorkflowFailure } from '../lib/callWorkflow'
import { photoFromFile, photoFromVideo, PhotoError, type Photo } from '../lib/photo'
import { useAllowance, allowanceText } from '../lib/useAllowance'
import { useAuth } from '../auth/AuthProvider'
import BaraPose from './mascot/BaraPose'
import ErrorNotice from './ErrorNotice'

type Mode = 'outfit' | 'linkedin_photo'
type Status = 'meets' | 'partly' | 'not_met' | 'cannot_see'
type Band = 'strong' | 'almost_there' | 'needs_work' | 'not_enough_visible'
type Source = { id: string; publisher?: string; title?: string; url: string; checked?: string }
export type OutfitReply = {
  mode: Mode
  overall_score: number | null
  band: Band
  summary: string
  strengths?: { id: string; label: string; compliment: string }[]
  top_fixes?: { id: string; label: string; fix: string }[]
  criteria?: { id: string; label: string; status: Status; observation?: string; fix?: string; source_ids?: string[] }[]
  sources?: Source[]
  closing_note?: string
  usage?: { used: number; limit: number }
  method_note?: string
  privacy_note?: string
}
type TrackedApp = { id: string; title: string; organisation: string }

const BAND_WORDS: Record<Band, string> = {
  strong: 'Looking great', almost_there: 'Almost there', needs_work: 'A few things to work on', not_enough_visible: 'Not enough of you in the photo',
}
const STATUS_WORDS: Record<Status, string> = {
  meets: 'Looks good', partly: 'Nearly there', not_met: 'Worth a small change', cannot_see: 'Can’t tell from this photo',
}
const LOADING_LINES = ['Looking at the fit…', 'Checking the light…', 'Thinking about the details…', 'Putting your checklist together…']
const PRIVACY_BOLD = 'Your photo stays private.'
const PRIVACY_TEXT = 'For privacy reasons, your photo is not saved or kept in any of our databases. It is checked by AI and then discarded straight away. We only record your score, how many checks you have used, and the tokens used.'
const CONSENT_TEXT = 'I understand my photo is checked by AI and is not saved.'
const BAD_FORM = 'Something was wrong with that photo or form. Try again.'

function Lock() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" />
    </svg>
  )
}

export default function OutfitCheck() {
  const { session } = useAuth()
  const allowance = useAllowance('outfit-check')
  const [mode, setMode] = useState<Mode | null>(null)
  const [role, setRole] = useState('')
  const [org, setOrg] = useState('')
  const [industry, setIndustry] = useState('')
  const [interviewType, setInterviewType] = useState('')
  const [dressCode, setDressCode] = useState('')
  const [detailsSeen, setDetailsSeen] = useState(false)
  const [apps, setApps] = useState<TrackedApp[]>([])
  const [tab, setTab] = useState<'upload' | 'camera'>('upload')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [photoNote, setPhotoNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [sending, setSending] = useState(false)
  const [lineIx, setLineIx] = useState(0)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [result, setResult] = useState<OutfitReply | null>(null)
  const [prevScore, setPrevScore] = useState<number | null>(null)
  const [cam, setCam] = useState<'off' | 'starting' | 'live' | 'denied' | 'error'>('off')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const headRef = useRef<HTMLHeadingElement>(null)

  // The student's tracked applications, to fill in the role and company
  useEffect(() => {
    if (!supabase || !session) return
    void supabase.from('applications').select('id, title, organisation').order('created_at', { ascending: false }).limit(30)
      .then(({ data, error }) => { if (!error && data) setApps(data as TrackedApp[]) })
  }, [session])

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCam((c) => (c === 'live' || c === 'starting' ? 'off' : c))
  }, [])
  useEffect(() => stopCamera, [stopCamera]) // leaving the panel always turns the camera off

  // Rotating lines while the check runs (it takes about 10 to 30 seconds)
  useEffect(() => {
    if (!sending) return
    const t = window.setInterval(() => setLineIx((i) => (i + 1) % LOADING_LINES.length), 2800)
    return () => window.clearInterval(t)
  }, [sending])

  // Which step we are on. Outfit has a details step first (done once the student presses Continue).
  const step = result ? 'result' : !mode ? 'mode' : mode === 'outfit' && !detailsSeen ? 'details' : 'photo'
  // Move keyboard focus to the new step's heading, so a screen reader announces it
  useEffect(() => { headRef.current?.focus() }, [step])

  function pickMode(m: Mode) { setMode(m); setFailure(null); setDetailsSeen(false) }
  function pickApp(id: string) {
    const a = apps.find((x) => x.id === id)
    if (a) { setRole(a.title); setOrg(a.organisation) }
  }
  function switchTab(t: 'upload' | 'camera') { if (t !== 'camera') stopCamera(); setTab(t); setPhotoNote('') }

  async function startCamera() {
    setPhotoNote(''); setCam('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      streamRef.current = stream
      setCam('live')
      requestAnimationFrame(() => { if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play().catch(() => undefined) } })
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      setCam(denied ? 'denied' : 'error')
    }
  }
  function takePhoto() {
    if (!videoRef.current) return
    try { setPhoto(photoFromVideo(videoRef.current)); setPhotoNote('') } catch { setPhotoNote('We couldn’t take that photo. Please try again.') }
    stopCamera()
  }
  async function onFile(file: File | undefined) {
    if (!file) return
    setPhotoNote('')
    try { setPhoto(await photoFromFile(file)) } catch (e) {
      const k = e instanceof PhotoError ? e.kind : 'unreadable'
      setPhotoNote(k === 'not_image' ? 'That file isn’t a photo. Please choose a JPEG, PNG or WebP picture.' : 'We couldn’t read that picture. Please try another one.')
    }
  }
  function retake() { setPhoto(null); setPhotoNote(''); setFailure(null); if (tab === 'camera') void startCamera() }

  const canSend = !!photo && consent && !sending && (mode === 'linkedin_photo' || !!(role.trim() || industry.trim()))

  async function check() {
    if (!photo || !mode || !consent) return
    setSending(true); setFailure(null); setLineIx(0)
    const target: Record<string, string> = {}
    if (mode === 'outfit') {
      if (role.trim()) target.role_title = role.trim()
      if (org.trim()) target.organisation = org.trim()
      if (industry.trim()) target.industry = industry.trim()
      if (interviewType) target.interview_type = interviewType
      if (dressCode.trim()) target.dress_code = dressCode.trim()
    } else if (industry.trim()) target.industry = industry.trim()
    const r = await callWorkflow<OutfitReply>('outfit-check', { mode, image: photo.dataUrl, source: photo.source, consent: true, target }, { timeoutMs: 90000 })
    setSending(false)
    if (r.ok) {
      setPhoto(null) // the photo is gone from this page as soon as the check is back
      setResult(r.data)
      allowance.refresh()
    } else {
      if (r.code === 'bad_image' || r.code === 'bad_input') setPhoto(null) // pick or take another one
      setFailure(r)
    }
  }

  function again() {
    if (result?.overall_score != null) setPrevScore(result.overall_score)
    setResult(null); setPhoto(null); setConsent(false); setFailure(null); setTab('upload'); setCam('off')
  }
  function restart() { again(); setPrevScore(null); setMode(null); setRole(''); setOrg(''); setIndustry(''); setInterviewType(''); setDressCode(''); setDetailsSeen(false) }

  // The workflow's own numbers win once a check is back (usage.limit is the plan's limit); before that, read plan_limits
  const left = result?.usage
    ? `${Math.max(0, result.usage.limit - result.usage.used)} of ${result.usage.limit} checks left this month`
    : allowanceText(allowance, 'checks')
  // A plan with a limit of 0 (Free) sees the upgrade card up front, not a form that can only fail
  const notOnPlan = !allowance.loading && allowance.limit === 0

  if (notOnPlan) {
    return (
      <div className="card stack-m premium-gate pro-gate flexcol" style={{ alignItems: 'center', textAlign: 'center', padding: 'clamp(24px,4vw,40px)' }}>
        <span className="pro-pill">Pro</span>
        <h2 style={{ fontSize: 22, margin: 0 }}>Outfit &amp; Photo Check is part of the Pro plan</h2>
        <p className="muted" style={{ margin: 0 }}>Upgrade to get a kind checklist review of your interview outfit or LinkedIn photo. Your photo is never saved.</p>
        <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
          <Link className="btn pri" to="/pricing/upgrade">Upgrade to Pro</Link>
          <Link className="btn" to="/pricing">Compare plans</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="oc stack-m">
      <div className="oc-top row between">
        <div className="row" style={{ gap: 10 }}>
          <h2 className="oc-title" ref={headRef} tabIndex={-1}>
            {step === 'mode' && 'What would you like checked?'}
            {step === 'details' && 'About the interview'}
            {step === 'photo' && (mode === 'outfit' ? 'Your interview outfit' : 'Your LinkedIn photo')}
            {step === 'result' && 'Your check'}
          </h2>
        </div>
        {left && <span className="small muted">{left}</span>}
      </div>

      {sending ? (
        <div className="oc-wait stack-s flexcol" role="status" aria-live="polite" style={{ alignItems: 'center', textAlign: 'center' }}>
          <BaraPose pose="hello" size={110} motion="idle" />
          <p style={{ margin: 0 }}><b>{LOADING_LINES[lineIx]}</b></p>
          <p className="small muted" style={{ margin: 0 }}>This takes about 10 to 30 seconds. Please keep this open.</p>
        </div>
      ) : step === 'mode' ? (
        <div className="oc-modes">
          <button type="button" className="oc-mode" onClick={() => pickMode('outfit')}>
            <b>Interview outfit</b>
            <span className="small muted">Dressed one level above the role.</span>
          </button>
          <button type="button" className="oc-mode" onClick={() => pickMode('linkedin_photo')}>
            <b>LinkedIn photo</b>
            <span className="small muted">A photo that looks like you at your best.</span>
          </button>
        </div>
      ) : step === 'details' ? (
        <form className="stack-s" onSubmit={(e) => { e.preventDefault(); if (role.trim() || industry.trim()) setDetailsSeen(true) }}>
          {apps.length > 0 && (
            <div className="field">
              <label htmlFor="oc-app">Use a tracked application (optional)</label>
              <select id="oc-app" className="inp" defaultValue="" onChange={(e) => pickApp(e.target.value)}>
                <option value="">Choose one…</option>
                {apps.map((a) => <option key={a.id} value={a.id}>{a.title} at {a.organisation}</option>)}
              </select>
            </div>
          )}
          <div className="oc-grid">
            <div className="field"><label htmlFor="oc-role">Role</label><input id="oc-role" className="inp" value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Audit Associate" maxLength={120} /></div>
            <div className="field"><label htmlFor="oc-org">Company</label><input id="oc-org" className="inp" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="e.g. A.F. Ferguson" maxLength={120} /></div>
            <div className="field"><label htmlFor="oc-ind">Industry <span className="muted small">(if you don’t have a specific role)</span></label><input id="oc-ind" className="inp" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Accounting" maxLength={120} /></div>
            <div className="field"><label htmlFor="oc-type">Interview type</label>
              <select id="oc-type" className="inp" value={interviewType} onChange={(e) => setInterviewType(e.target.value)}>
                <option value="">Not sure</option><option value="in_person">In person</option><option value="video">Video call</option><option value="career_fair">Career fair</option>
              </select>
            </div>
          </div>
          <div className="field"><label htmlFor="oc-dress">Dress code <span className="muted small">(optional, if the employer said one)</span></label><input id="oc-dress" className="inp" value={dressCode} onChange={(e) => setDressCode(e.target.value)} placeholder="e.g. Business formal" maxLength={120} /></div>
          <p className="small muted" style={{ margin: 0 }}>Add a role or an industry so we know what to compare with.</p>
          <div className="row" style={{ gap: 8 }}>
            <button type="submit" className="btn pri" disabled={!(role.trim() || industry.trim())}>Continue</button>
            <button type="button" className="btn ghost" onClick={() => setMode(null)}>Back</button>
          </div>
        </form>
      ) : step === 'photo' ? (
        <div className="stack-m">
          {mode === 'linkedin_photo' && (
            <div className="field"><label htmlFor="oc-ind2">Industry <span className="muted small">(optional, helps)</span></label><input id="oc-ind2" className="inp" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Marketing" maxLength={120} /></div>
          )}
          {failure && (failure.code === 'bad_image' || failure.code === 'bad_input') && (
            <div className="oc-note" role="alert">{failure.code === 'bad_input' ? BAD_FORM : failure.message}{failure.code === 'bad_image' && ' This didn’t use up a check.'}</div>
          )}
          {failure && failure.code === 'limit_reached' && failure.limit === 0 && (
            <div className="oc-note" role="alert">This is part of the Pro plan. <Link to="/pricing/upgrade">Upgrade to Pro</Link></div>
          )}
          {failure && failure.code === 'limit_reached' && (failure.limit ?? 0) > 0 && (
            <div className="oc-note" role="alert">You have used all {failure.limit} checks this month. They reset on the 1st. <Link to="/pricing">Compare plans</Link></div>
          )}
          {failure && failure.code !== 'bad_image' && failure.code !== 'bad_input' && failure.code !== 'limit_reached' && (
            <ErrorNotice failure={failure} onRetry={failure.retryable ? () => void check() : undefined} onDismiss={() => setFailure(null)} />
          )}

          <div className="oc-photo">
            <div className="oc-tabs" role="tablist" aria-label="How to add your photo">
              <button type="button" role="tab" aria-selected={tab === 'upload'} className={tab === 'upload' ? 'on' : ''} onClick={() => switchTab('upload')}>Upload</button>
              <button type="button" role="tab" aria-selected={tab === 'camera'} className={tab === 'camera' ? 'on' : ''} onClick={() => switchTab('camera')}>Take a photo</button>
            </div>

            {photo ? (
              <div className="oc-preview stack-s">
                <img src={photo.dataUrl} alt="Your photo, shown only to you" className={photo.source === 'camera' ? 'mirror' : ''} />
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="btn sm" onClick={retake}>{photo.source === 'camera' ? 'Retake' : 'Choose another'}</button>
                </div>
              </div>
            ) : tab === 'upload' ? (
              <label className="oc-drop">
                <input type="file" accept="image/*" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
                <b>Choose a photo</b>
                <span className="small muted">{mode === 'outfit' ? 'A full-length photo works best.' : 'Face and shoulders, a plain background, soft light.'}</span>
              </label>
            ) : (
              <div className="oc-cam stack-s">
                {cam === 'live' ? (
                  <>
                    <div className="oc-video"><video ref={videoRef} playsInline muted aria-label="Camera preview, shown only to you" /><span className={`oc-guide ${mode === 'linkedin_photo' ? 'oval' : 'full'}`} aria-hidden="true" /></div>
                    <div className="row" style={{ gap: 8 }}>
                      <button type="button" className="btn pri" onClick={takePhoto}>Take photo</button>
                      <button type="button" className="btn ghost" onClick={stopCamera}>Cancel</button>
                    </div>
                    <p className="small muted" style={{ margin: 0 }}>A window in front of you works best.</p>
                  </>
                ) : (
                  <div className="oc-drop as-div">
                    {cam === 'denied' && <p className="small" style={{ margin: 0 }}>We can’t use the camera. You can allow it in your browser settings, or use Upload instead.</p>}
                    {cam === 'error' && <p className="small" style={{ margin: 0 }}>We couldn’t start a camera on this device. Please use Upload instead.</p>}
                    <button type="button" className="btn pri" onClick={() => void startCamera()} disabled={cam === 'starting'}>{cam === 'starting' ? 'Starting camera…' : cam === 'off' ? 'Open camera' : 'Try the camera again'}</button>
                    <span className="small muted">We only ask for the camera when you press this.</span>
                  </div>
                )}
              </div>
            )}
            {photoNote && <p className="small oc-note-inline" role="alert">{photoNote}</p>}
          </div>

          <p className="oc-privacy" role="note"><Lock /><span><b>{PRIVACY_BOLD}</b> {PRIVACY_TEXT}</span></p>
          <label className="check oc-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{CONSENT_TEXT}</span>
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn pri" onClick={() => void check()} disabled={!canSend}>Check my {mode === 'outfit' ? 'outfit' : 'photo'}</button>
            <button type="button" className="btn ghost" onClick={() => { stopCamera(); if (mode === 'outfit') setDetailsSeen(false); else setMode(null) }}>Back</button>
          </div>
          {prevScore !== null && <p className="small muted" style={{ margin: 0 }}>Your last score was {prevScore}. Made a change? Check again and compare.</p>}
        </div>
      ) : result ? (
        <OutfitResult reply={result} prevScore={prevScore} onAgain={again} onRestart={restart} />
      ) : null}
    </div>
  )
}

// ---------- the result: kind, in this order: summary, what's working, small things to polish, details, closing note ----------
function OutfitResult({ reply, prevScore, onAgain, onRestart }: { reply: OutfitReply; prevScore: number | null; onAgain: () => void; onRestart: () => void }) {
  const [copied, setCopied] = useState(false)
  const score = reply.overall_score
  const strengths = reply.strengths ?? []
  const fixes = reply.top_fixes ?? []
  const criteria = reply.criteria ?? []
  const sources = reply.sources ?? []
  const small = reply.band === 'needs_work'

  async function copyTips() {
    const text = fixes.map((f) => `- ${f.label}: ${f.fix}`).join('\n')
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }

  return (
    <div className="oc-result stack-m" aria-live="polite">
      <div className="oc-head">
        {score !== null && score !== undefined ? (
          <div className={`oc-ring${small ? ' small' : ''}`} style={{ ['--p' as string]: score }} role="img" aria-label={`Score ${score} out of 100`}><span>{score}</span></div>
        ) : null}
        <div className="stack-xs">
          <h3 className="oc-band">{BAND_WORDS[reply.band] ?? 'Your check'}</h3>
          {score === null || score === undefined ? <p className="small muted" style={{ margin: 0 }}>Not enough of you is in the photo to give a score. Try again with a photo that shows a bit more.</p> : null}
          {reply.method_note && <p className="small muted" style={{ margin: 0 }}>{reply.method_note}</p>}
          {prevScore !== null && score !== null && score !== undefined && <p className="small muted" style={{ margin: 0 }}>Last time: {prevScore}. This time: {score}.</p>}
        </div>
      </div>

      <p className="oc-summary">{reply.summary}</p>

      {strengths.length > 0 && (
        <section className="stack-s" aria-labelledby="oc-work-h">
          <h3 id="oc-work-h">What’s working</h3>
          <ul className="oc-ticks">
            {strengths.map((s) => <li key={s.id}><b>{s.label}.</b> {s.compliment}</li>)}
          </ul>
        </section>
      )}

      {fixes.length > 0 ? (
        <section className="stack-s" aria-labelledby="oc-fix-h">
          <h3 id="oc-fix-h">Small things to polish</h3>
          <ul className="oc-fixes">
            {fixes.map((f) => <li key={f.id}><b>{f.label}</b><span>{f.fix}</span></li>)}
          </ul>
        </section>
      ) : (
        score !== null && score !== undefined && <p className="oc-celebrate"><b>Nothing to fix here.</b> That’s a great look.</p>
      )}

      {criteria.length > 0 && (
        <details className="oc-details">
          <summary>See all the details</summary>
          <ul className="oc-criteria">
            {criteria.map((c) => (
              <li key={c.id}>
                <div className="row between"><b>{c.label}</b><span className={`oc-status ${c.status}`}>{STATUS_WORDS[c.status] ?? c.status}</span></div>
                {c.observation && <p>{c.observation}</p>}
                {c.fix && c.status !== 'meets' && c.status !== 'cannot_see' && <p className="muted">{c.fix}</p>}
                {c.source_ids && c.source_ids.length > 0 && (
                  <p className="oc-sources small">
                    Based on:{' '}
                    {c.source_ids.map((id) => {
                      const s = sources.find((x) => x.id === id)
                      return s ? <a key={id} className="chip line" href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}>{s.publisher || s.title || id}</a> : null
                    })}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      {reply.closing_note && <p className="oc-closing">{reply.closing_note}</p>}

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn pri" onClick={onAgain}>Check another photo</button>
        {fixes.length > 0 && <button type="button" className="btn" onClick={() => void copyTips()}>{copied ? 'Copied' : 'Copy the tips'}</button>}
        <button type="button" className="btn ghost" onClick={onRestart}>Start over</button>
      </div>
      {reply.usage && <p className="small muted" style={{ margin: 0 }}>{Math.max(0, reply.usage.limit - reply.usage.used)} of {reply.usage.limit} checks left this month.</p>}
      <p className="oc-privacy" role="note"><Lock /><span>{reply.privacy_note || `${PRIVACY_BOLD} ${PRIVACY_TEXT}`}</span></p>
    </div>
  )
}
