// /history — everything the student has run so far, newest first, in one list:
//  - career-track reports      interest_results     (n8n onboard-tracks)
//  - LinkedIn imports          linkedin_imports     (n8n linkedin-import)
//  - match refreshes           ai_runs              (n8n opportunity-matches; the list itself lives on /matches)
//  - Check my fit              job_fit_checks       (n8n job-fit-check)
//  - CV reviews                cv_suggestions       (n8n cv-review; grouped per review)
//  - Coach questions           coach_messages       (n8n coach-message; a question with the reply after it)
//  - Interview practice        interview_sessions   (n8n interview-grading; finished sessions only, report + PDF)
//  - Outfit & Photo checks     outfit_checks        (n8n outfit-check; score only, never a photo)
// Each row opens to show its details. Only the student's own rows (row-level security + user_id filter).
// Reads only. Writes: nothing. Webhooks: none.
// The first two sources are required; if any other one can't be read, the page still shows the rest
// and says which kinds are missing, rather than failing the whole page.
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import BaraPose from '../../components/mascot/BaraPose'
import BaraPeek from '../../components/mascot/BaraPeek'
import { downloadReportPdf, isReport, RATING_LABEL, type InterviewReport } from '../../lib/interviewReport'

type TrackRow = { track_key: string; score?: number; reason?: string }
type Sug = { status: string; original_text: string | null; suggested_text: string; final_text: string | null }
type Item =
  | { kind: 'tracks'; id: string; at: string; tracks: TrackRow[]; confidence: number | null; needs_followup: boolean }
  | { kind: 'import'; id: string; at: string; url: string; status: string; mapped: Record<string, unknown> | null }
  | { kind: 'matches'; id: string; at: string }
  | { kind: 'fit'; id: string; at: string; title: string | null; organisation: string | null; verdict: string; score: number | null; result: Record<string, unknown> }
  | { kind: 'cv'; id: string; at: string; sugs: Sug[] }
  | { kind: 'coach'; id: string; at: string; question: string; answer: string | null }
  | { kind: 'interview'; id: string; at: string; role: string | null; status: string; score: number | null; report: InterviewReport | null }
  | { kind: 'outfit'; id: string; at: string; mode: string; role: string | null; score: number | null; band: string | null }

const KIND_LABEL: Record<Item['kind'], string> = {
  tracks: 'Career tracks', import: 'LinkedIn import', matches: 'Matches', fit: 'Check my fit',
  cv: 'CV review', coach: 'Coach', interview: 'Interview', outfit: 'Outfit check',
}

const LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load your history. Please try again.', retryable: true }

const IMPORT_STATUS: Record<string, [string, string]> = {
  success: ['Imported', 'teal'],
  empty: ['Profile empty or private', 'gold'],
  failed: ['Didn’t work', 'coral'],
  pending: ['Didn’t finish', 'line'],
}
const VERDICT: Record<string, [string, string]> = {
  good_fit: ['Good fit', 'teal'],
  possible_fit: ['Possible fit', 'gold'],
  not_eligible: ['Not eligible', 'coral'],
  not_a_job: ['Not a job post', 'line'],
}
const OUTFIT_BAND: Record<string, string> = {
  strong: 'Looking great', almost_there: 'Nearly there', needs_work: 'Needs work', not_enough_visible: 'Not enough visible',
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '')
const short = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

export default function History() {
  const { session } = useAuth()
  const uid = session?.user.id
  const [items, setItems] = useState<Item[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [missing, setMissing] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    if (!supabase || !uid) return
    setLoading(true)
    setFailed(false)
    const sb = supabase
    const [ir, li, t, mr, jf, cs, cm, iv, oc] = await Promise.all([
      sb.from('interest_results').select('id, tracks, confidence, needs_followup, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
      sb.from('linkedin_imports').select('id, linkedin_url, status, mapped, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
      sb.from('career_tracks').select('key, name'),
      sb.from('ai_runs').select('id, created_at').eq('user_id', uid).eq('workflow', 'opportunity-matches').eq('status', 'success').order('created_at', { ascending: false }).limit(30),
      sb.from('job_fit_checks').select('id, title, organisation, verdict, fit_score, result, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
      sb.from('cv_suggestions').select('id, ai_run_id, status, original_text, suggested_text, final_text, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(400),
      sb.from('coach_messages').select('id, role, content, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(120),
      sb.from('interview_sessions').select('id, role_title, status, overall_score, report, started_at').eq('user_id', uid).eq('status', 'completed').order('started_at', { ascending: false }).limit(30),
      sb.from('outfit_checks').select('id, mode, role_title, overall_score, band, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
    ])
    if (ir.error || li.error || t.error) {
      console.error('History load failed', ir.error || li.error || t.error)
      setFailed(true)
      setLoading(false)
      return
    }
    const gaps: string[] = []
    const ok = <T,>(r: { data: T[] | null; error: unknown }, label: string): T[] => {
      if (r.error) { console.error(`History: couldn’t load ${label}`, r.error); gaps.push(label); return [] }
      return r.data || []
    }
    setNames(Object.fromEntries(((t.data || []) as { key: string; name: string }[]).map((x) => [x.key, x.name])))

    // CV suggestions arrive one row per line; one review = one ai_run (or, for old rows, one minute).
    const reviews = new Map<string, { at: string; sugs: Sug[] }>()
    for (const s of ok(cs, 'CV reviews') as { id: string; ai_run_id: string | null; status: string; original_text: string | null; suggested_text: string; final_text: string | null; created_at: string }[]) {
      const key = s.ai_run_id || s.created_at.slice(0, 16)
      const g = reviews.get(key) || { at: s.created_at, sugs: [] }
      if (s.created_at < g.at) g.at = s.created_at
      g.sugs.push(s)
      reviews.set(key, g)
    }

    // Coach: each student question, with the reply that came straight after it.
    const msgs = (ok(cm, 'Coach questions') as { id: string; role: string; content: string; created_at: string }[]).slice().reverse()
    const coach: Item[] = []
    msgs.forEach((m, i) => {
      if (m.role !== 'user') return
      const next = msgs[i + 1]
      coach.push({ kind: 'coach', id: m.id, at: m.created_at, question: m.content, answer: next && next.role === 'assistant' ? next.content : null })
    })

    const all: Item[] = [
      ...(ir.data || []).map((r) => ({ kind: 'tracks' as const, id: r.id, at: r.created_at, tracks: (r.tracks || []) as TrackRow[], confidence: r.confidence, needs_followup: r.needs_followup })),
      ...(li.data || []).map((r) => ({ kind: 'import' as const, id: r.id, at: r.created_at, url: r.linkedin_url, status: r.status, mapped: r.mapped as Record<string, unknown> | null })),
      ...(ok(mr, 'match refreshes') as { id: string; created_at: string }[]).map((r) => ({ kind: 'matches' as const, id: r.id, at: r.created_at })),
      ...(ok(jf, 'Check my fit') as { id: string; title: string | null; organisation: string | null; verdict: string; fit_score: number | null; result: Record<string, unknown> | null; created_at: string }[])
        .map((r) => ({ kind: 'fit' as const, id: r.id, at: r.created_at, title: r.title, organisation: r.organisation, verdict: r.verdict, score: r.fit_score, result: r.result || {} })),
      ...[...reviews.entries()].map(([key, g]) => ({ kind: 'cv' as const, id: key, at: g.at, sugs: g.sugs })),
      ...coach,
      ...(ok(iv, 'interviews') as { id: string; role_title: string | null; status: string; overall_score: number | null; report: unknown; started_at: string }[])
        .map((r) => ({ kind: 'interview' as const, id: r.id, at: r.started_at, role: r.role_title, status: r.status, score: r.overall_score === null ? null : Number(r.overall_score), report: isReport(r.report) ? r.report : null })),
      ...(ok(oc, 'outfit checks') as { id: string; mode: string; role_title: string | null; overall_score: number | null; band: string | null; created_at: string }[])
        .map((r) => ({ kind: 'outfit' as const, id: r.id, at: r.created_at, mode: r.mode, role: r.role_title, score: r.overall_score, band: r.band })),
    ].sort((a, b) => b.at.localeCompare(a.at))
    setItems(all)
    setMissing(gaps)
    setLoading(false)
  }, [uid])

  useEffect(() => { void load() }, [load])

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)' }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>History</h1>
          <p className="muted">Everything you’ve run, newest first: career tracks, matches, fit checks, CV reviews, coach questions, interviews and outfit checks. Tap one to see the details.</p>
        </div>
        <BaraPeek pose="hello" />
      </div>

      {loading ? (
        <div className="card row" role="status"><span className="spinner" /><span className="muted">Loading your history…</span></div>
      ) : failed ? (
        <ErrorNotice failure={LOAD_FAILED} onRetry={load} />
      ) : items.length === 0 ? (
        <div className="card stack-s" style={{ textAlign: 'center', padding: '28px 18px', alignItems: 'center' }}>
          <BaraPose pose="hello" size={120} className="center" />
          <b>Nothing here yet</b>
          <p className="small muted">Your career tracks, matches, CV reviews, coach questions and practice interviews will be saved here.</p>
          <div><Link className="btn pri sm" to="/onboarding">Get your career tracks</Link></div>
        </div>
      ) : (
        <div className="faq stack-s" style={{ maxWidth: 820 }}>
          {missing.length > 0 && (
            <p className="small muted" role="status">Some of your history couldn’t load just now ({missing.join(', ')}). <button type="button" className="btn ghost sm" onClick={() => void load()}>Try again</button></p>
          )}
          {items.map((it) => (
            <details key={`${it.kind}-${it.id}`}>
              <summary>
                <span className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                  <span className="chip teal">{KIND_LABEL[it.kind]}</span>
                  <SummaryText it={it} names={names} />
                  <span className="small muted num">{fmt(it.at)}</span>
                </span>
              </summary>
              <Detail it={it} names={names} />
            </details>
          ))}
        </div>
      )}
    </div>
  )
}

function SummaryText({ it, names }: { it: Item; names: Record<string, string> }) {
  switch (it.kind) {
    case 'tracks':
      return <span className="small">{it.tracks.slice(0, 3).map((t) => names[t.track_key] || t.track_key).join(', ') || 'Report'}</span>
    case 'import':
      return <span className={`chip ${IMPORT_STATUS[it.status]?.[1] || 'line'}`}>{IMPORT_STATUS[it.status]?.[0] || it.status}</span>
    case 'matches':
      return <span className="small">Your matches were refreshed</span>
    case 'fit':
      return (
        <>
          <span className="small">{short([it.title || 'Job opening', it.organisation].filter(Boolean).join(', '), 60)}</span>
          <span className={`chip ${VERDICT[it.verdict]?.[1] || 'line'}`}>{VERDICT[it.verdict]?.[0] || it.verdict}{it.score !== null && it.verdict !== 'not_a_job' ? ` · ${it.score}` : ''}</span>
        </>
      )
    case 'cv': {
      const kept = it.sugs.filter((s) => s.status === 'accepted' || s.status === 'edited').length
      const decided = it.sugs.filter((s) => s.status !== 'pending').length
      return <span className="small">{it.sugs.length} suggestions, {decided} decided, {kept} kept</span>
    }
    case 'coach':
      return <span className="small">{short(it.question)}</span>
    case 'interview':
      return (
        <>
          <span className="small">{short(it.role || 'Practice interview', 60)}</span>
          {it.report ? <span className="chip line num">{it.report.band}, {it.report.overall_score.toFixed(1)} / 10</span>
            : it.status === 'completed' && it.score !== null ? <span className="chip line num">{it.score.toFixed(1)} / 10</span>
            : <span className="chip line">{it.status === 'abandoned' ? 'Ended early' : 'Not finished'}</span>}
        </>
      )
    case 'outfit':
      return (
        <>
          <span className="small">{it.mode === 'linkedin_photo' ? 'LinkedIn photo' : short(it.role || 'Interview outfit', 60)}</span>
          <span className="chip line num">{it.score !== null ? `${it.score}` : ''}{it.band ? `${it.score !== null ? ' · ' : ''}${OUTFIT_BAND[it.band] || it.band}` : ''}</span>
        </>
      )
  }
}

function Detail({ it, names }: { it: Item; names: Record<string, string> }) {
  switch (it.kind) {
    case 'tracks': return <TracksDetail it={it} names={names} />
    case 'import': return <ImportDetail it={it} />
    case 'matches':
      return <Box><p style={{ margin: 0 }}>We checked the openings against your profile. Your current list is on <Link to="/matches">Matches</Link>.</p></Box>
    case 'fit': return <FitDetail it={it} />
    case 'cv': return <CvDetail it={it} />
    case 'coach':
      return (
        <Box>
          <p style={{ margin: 0 }}><b>You asked:</b> {it.question}</p>
          {it.answer ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--ink2)' }}><b style={{ color: 'var(--ink)' }}>Bara:</b> {it.answer.replace(/\*\*/g, '')}</p>
            : <p className="muted" style={{ margin: 0 }}>No reply was saved for this one.</p>}
          <Link className="small" to="/coach">Open Coach</Link>
        </Box>
      )
    case 'interview': return <InterviewDetail it={it} />
    case 'outfit':
      return (
        <Box>
          <p style={{ margin: 0 }}>{it.score !== null ? <>Score <b className="num">{it.score}</b> / 100{it.band ? `, ${OUTFIT_BAND[it.band] || it.band}` : ''}.</> : 'Not enough of the outfit was visible to score it.'}</p>
          <p className="muted" style={{ margin: 0 }}>Only the score and the date are kept. The photo was never saved.</p>
          <Link className="small" to="/look-check">Open Outfit &amp; Photo Check</Link>
        </Box>
      )
  }
}

function Box({ children }: { children: ReactNode }) {
  return <div className="stack-s small" style={{ paddingBottom: 16 }}>{children}</div>
}

function FitDetail({ it }: { it: Extract<Item, { kind: 'fit' }> }) {
  const r = it.result
  const rows: [string, string][] = [
    ['Why you fit', str(r.why_you_fit)], ['What you’re missing', str(r.what_you_are_missing)], ['Tip', str(r.tip)],
  ].filter(([, v]) => v) as [string, string][]
  return (
    <Box>
      {it.verdict === 'not_a_job' ? <p style={{ margin: 0 }}>That didn’t look like a job post, so nothing was scored.</p>
        : rows.length ? rows.map(([k, v]) => <p key={k} style={{ margin: 0 }}><b>{k}:</b> <span style={{ color: 'var(--ink2)' }}>{v}</span></p>)
        : <p style={{ margin: 0 }}>{VERDICT[it.verdict]?.[0] || it.verdict}{it.score !== null ? `, fit ${it.score} / 100` : ''}.</p>}
      <Link className="small" to="/matches">Check another job</Link>
    </Box>
  )
}

function CvDetail({ it }: { it: Extract<Item, { kind: 'cv' }> }) {
  const kept = it.sugs.filter((s) => s.status === 'accepted' || s.status === 'edited')
  return (
    <Box>
      {kept.length ? (
        <>
          <b>Lines you kept</b>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {kept.slice(0, 8).map((s, i) => <li key={i} style={{ margin: '4px 0' }}>{s.final_text || s.suggested_text}</li>)}
          </ul>
          {kept.length > 8 && <span className="muted">and {kept.length - 8} more</span>}
        </>
      ) : <p style={{ margin: 0 }}>You haven’t kept any of these suggestions yet.</p>}
      <Link className="small" to="/cv">Open CV studio</Link>
    </Box>
  )
}

function InterviewDetail({ it }: { it: Extract<Item, { kind: 'interview' }> }) {
  const r = it.report
  if (!r) {
    return (
      <Box>
        <p style={{ margin: 0 }}>{it.status === 'abandoned' ? 'This session was ended early, so there is no report.' : it.status === 'completed' ? 'This session finished before reports were added.' : 'This session wasn’t finished.'}</p>
        <Link className="small" to="/interview">Open Interview practice</Link>
      </Box>
    )
  }
  return (
    <Box>
      <p style={{ margin: 0 }}>{r.headline}</p>
      {r.behaviours.length > 0 && (
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 14px' }}>
          {r.behaviours.map((b) => <Fragment key={b.key}><dt className="muted">{b.name}</dt><dd style={{ margin: 0 }}>{RATING_LABEL[b.rating]}</dd></Fragment>)}
        </dl>
      )}
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {r.answers.map((a) => <li key={a.question_index} style={{ margin: '4px 0' }}>{a.question} <span className="muted num">{a.score.toFixed(1)} / 10</span></li>)}
      </ol>
      <div><button type="button" className="btn pri sm" onClick={() => void downloadReportPdf(r, new Date(it.at))}>Download report (PDF)</button></div>
    </Box>
  )
}

function TracksDetail({ it, names }: { it: Extract<Item, { kind: 'tracks' }>; names: Record<string, string> }) {
  return (
    <div className="stack-s" style={{ paddingBottom: 16 }}>
      {it.confidence !== null && <span className="small muted num">Confidence {Math.round(Number(it.confidence) * 100)}%{it.needs_followup ? '. We asked a couple of follow-up questions.' : ''}</span>}
      <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
        {it.tracks.slice(0, 3).map((t) => (
          <li key={t.track_key} style={{ margin: '6px 0' }}>
            <b>{names[t.track_key] || t.track_key}</b>{t.reason ? <>: <span style={{ color: 'var(--ink2)' }}>{t.reason}</span></> : null}
          </li>
        ))}
      </ol>
    </div>
  )
}

function ImportDetail({ it }: { it: Extract<Item, { kind: 'import' }> }) {
  const m = it.mapped || {}
  const s = (k: string) => (m[k] === null || m[k] === undefined ? '' : String(m[k]))
  const list = (k: string) => (Array.isArray(m[k]) ? (m[k] as unknown[]) : [])
  const rows: [string, string][] = [
    ['Name', s('full_name')], ['Headline', s('headline')], ['City', s('city')], ['University', s('university')],
    ['Degree', [s('degree'), s('major')].filter(Boolean).join(', ')], ['Graduation year', s('grad_year')],
    ['Skills', list('skills').map(String).join(', ')], ['Roles found', list('experience').length ? String(list('experience').length) : ''],
  ].filter(([, v]) => v) as [string, string][]
  return (
    <div className="stack-s small" style={{ paddingBottom: 16 }}>
      <span className="muted" style={{ wordBreak: 'break-all' }}>{it.url}</span>
      {it.status === 'success' && rows.length ? (
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 14px' }}>
          {rows.map(([k, v]) => <Fragment key={k}><dt className="muted">{k}</dt><dd style={{ margin: 0 }}>{v}</dd></Fragment>)}
        </dl>
      ) : it.status === 'empty' ? (
        <p style={{ margin: 0 }}>We couldn’t read details from that profile. It may be private. You can fill in your details by hand.</p>
      ) : it.status === 'success' ? (
        <p style={{ margin: 0 }}>The import worked but didn’t find any details.</p>
      ) : (
        <p style={{ margin: 0 }}>This import didn’t work. You can try again from <Link to="/onboarding?edit=1">your details</Link>, or fill them in by hand.</p>
      )}
    </div>
  )
}
