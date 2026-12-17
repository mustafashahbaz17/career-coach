// /admin — Admin page (only for accounts with profiles.is_admin = true; everyone else sees a short notice).
// No AI and no n8n: everything comes from the admin views and functions in supabase/03 and 06, which
// themselves return nothing unless the caller is an admin, so hiding the page is only for tidiness.
//  - Overview: students, onboarding, plans, sign-ups per day (admin_students, admin_signups_daily) and
//    AI runs/cost per feature for the last 30 days (admin_ai_costs).
//  - Students: everyone, with a plan menu (admin_set_plan) for testers.
//  - Opportunity review: what the scout found (opportunity_candidates_pending). Approve needs the
//    "I opened the link" tick (approve_opportunity_candidate); reject needs a reason (reject_opportunity_candidate).
//  - Opportunities: the live list (admins can read and edit every row, 03 §5). Unverified ones first, soonest
//    deadline first; "Mark verified" (after ticking "I opened the link") sets verified + last_checked.
//  - Failures: the latest failed AI runs (admin_failed_runs).
//  - Vent safety: how many vent messages per day were labelled ok/distress/crisis (vent_safety_daily). Never the words.
//  - Recruiter Connect (sample): see RecruiterConnect.tsx. This tab is the one exception to "no n8n": it calls recruiter-chat.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import { daysLeft, formatDate, todayPk } from '../../lib/deadlines'
import RecruiterConnect from './RecruiterConnect'

type Student = { id: string; email: string; full_name: string | null; university: string | null; plan: string; onboarding_step: string | null; is_admin: boolean; signed_up_at: string; last_sign_in_at: string | null; ai_runs_this_month: number; failed_runs_this_month: number; cost_pkr_this_month: number; applications: number }
type Cost = { feature: string; runs: number; succeeded: number; failed: number; blocked_by_limit: number; success_pct: number | null; avg_latency_ms: number | null; cost_pkr: number; pkr_per_successful_run: number | null; students: number }
type Failed = { id: string; created_at: string; email: string | null; feature: string; model: string | null; error_code: string | null; error_message: string | null; latency_ms: number | null }
type Signup = { day: string; signups: number; finished_onboarding: number }
type Candidate = { id: string; title: string; organisation: string; kind: string; city: string | null; remote: boolean; description: string | null; apply_url: string; deadline: string | null; min_cgpa: number | null; degrees: string[]; grad_years: number[]; gender_rule: string; nationality_rule: string | null; source_url: string; source_name: string | null; evidence: string; ai_confidence: number | null; found_at: string }
type VentDay = { day: string; safety_label: string; messages: number }
type Opp = { id: string; title: string; organisation: string; kind: string; city: string | null; remote: boolean; apply_url: string; source_url: string | null; deadline: string | null; min_cgpa: number | null; degrees: string[]; grad_years: number[]; gender_rule: string; nationality_rule: string | null; verified: boolean; last_checked: string | null; is_sample: boolean }

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'students', label: 'Students' },
  { key: 'review', label: 'Opportunity review' },
  { key: 'opps', label: 'Opportunities' },
  { key: 'failures', label: 'Failures' },
  { key: 'vent', label: 'Vent safety' },
  { key: 'recruiters', label: 'Recruiter Connect (sample)' },
] as const
type Tab = (typeof TABS)[number]['key']

const LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load the admin data. Please try again.', retryable: true }
// Errors the review functions raise, in plain words
const RPC_ERRORS: Record<string, string> = {
  not_admin: 'Only admins can do this.',
  not_checked: 'Tick “I opened the link” first.',
  not_found: 'That item no longer exists. Refresh the list.',
  not_pending: 'Someone already reviewed this one. Refresh the list.',
  deadline_passed: 'Its deadline has passed, so it can’t be approved. Reject it instead.',
  bad_input: 'That isn’t a valid choice.',
}
function rpcMessage(err: { message?: string } | null): string {
  const m = err?.message || ''
  const key = Object.keys(RPC_ERRORS).find((k) => m.includes(k))
  return key ? RPC_ERRORS[key] : 'That didn’t work. Please try again.'
}
const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' }) : '—')
const pkr = (n: number | null | undefined) => `PKR ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`

export default function Admin() {
  const { profile } = useAuth()
  const [tab, setTab] = useState<Tab>('overview')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [students, setStudents] = useState<Student[]>([])
  const [costs, setCosts] = useState<Cost[]>([])
  const [fails, setFails] = useState<Failed[]>([])
  const [signups, setSignups] = useState<Signup[]>([])
  const [cands, setCands] = useState<Candidate[]>([])
  const [vent, setVent] = useState<VentDay[]>([])
  const [opps, setOpps] = useState<Opp[]>([])

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setFailed(false)
    const [s, c, f, d, k, v, o] = await Promise.all([
      supabase.from('admin_students').select('*').order('signed_up_at', { ascending: false }),
      supabase.from('admin_ai_costs').select('*'),
      supabase.from('admin_failed_runs').select('*').limit(50),
      supabase.from('admin_signups_daily').select('*'),
      supabase.from('opportunity_candidates_pending').select('*'),
      supabase.from('vent_safety_daily').select('*').order('day', { ascending: false }).limit(90),
      supabase.from('opportunities').select('id, title, organisation, kind, city, remote, apply_url, source_url, deadline, min_cgpa, degrees, grad_years, gender_rule, nationality_rule, verified, last_checked, is_sample')
        .order('deadline', { ascending: true, nullsFirst: false }).limit(500),
    ])
    const err = s.error || c.error || f.error || d.error || k.error || v.error || o.error
    if (err) { console.error('Loading admin data failed', err); setFailed(true) }
    else {
      setStudents(s.data as Student[]); setCosts(c.data as Cost[]); setFails(f.data as Failed[])
      setSignups(d.data as Signup[]); setCands(k.data as Candidate[]); setVent(v.data as VentDay[]); setOpps(o.data as Opp[])
    }
    setLoading(false)
  }, [])

  const isAdmin = profile?.is_admin === true
  const unverifiedOpen = opps.filter((o) => !o.verified && !isClosed(o.deadline)).length
  useEffect(() => { if (isAdmin) void load() }, [isAdmin, load])

  if (!isAdmin) {
    return (
      <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)' }}>
        <div className="card stack-s" style={{ maxWidth: 560 }}>
          <h1 style={{ fontSize: 28 }}>Admins only</h1>
          <p className="muted" style={{ margin: 0 }}>This page is for the Career Coach team. If you should have access, ask the data lead to set <code>is_admin</code> on your profile.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="wrap admin" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Admin</h1>
          <p className="muted">Students, AI costs, the opportunity scout’s finds and failures. Visible to admins only.</p>
        </div>
        <button type="button" className="btn sm" onClick={() => void load()} disabled={loading}>{loading ? <><span className="spinner" /> Loading…</> : 'Refresh'}</button>
      </div>

      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" id={`tab-${t.key}`} aria-selected={tab === t.key} aria-controls={`panel-${t.key}`}
            className={`btn sm ${tab === t.key ? '' : 'ghost'}`} onClick={() => setTab(t.key)}>
            {t.label}{t.key === 'review' && cands.length > 0 && <span className="admin-badge">{cands.length}</span>}
            {t.key === 'opps' && unverifiedOpen > 0 && <span className="admin-badge">{unverifiedOpen}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {loading && !students.length ? (
          <div className="row" role="status"><span className="spinner" /><span className="muted">Loading…</span></div>
        ) : failed ? (
          <ErrorNotice failure={LOAD_FAILED} onRetry={load} />
        ) : tab === 'overview' ? (
          <Overview students={students} signups={signups} costs={costs} pending={cands.length + unverifiedOpen} failures={fails.length} />
        ) : tab === 'students' ? (
          <Students students={students} onChanged={load} />
        ) : tab === 'review' ? (
          <Review cands={cands} onDone={(id) => setCands((list) => list.filter((c) => c.id !== id))} />
        ) : tab === 'opps' ? (
          <Opportunities opps={opps} onChange={(id, ch) => setOpps((list) => list.map((x) => (x.id === id ? { ...x, ...ch } : x)))} />
        ) : tab === 'failures' ? (
          <Failures rows={fails} />
        ) : tab === 'recruiters' ? (
          <RecruiterConnect />
        ) : (
          <VentSafety rows={vent} />
        )}
      </div>
    </div>
  )
}

function Stat({ n, label }: { n: string | number; label: string }) {
  return <div className="card admin-stat"><b className="num">{n}</b><span className="small muted">{label}</span></div>
}

function Overview({ students, signups, costs, pending, failures }: { students: Student[]; signups: Signup[]; costs: Cost[]; pending: number; failures: number }) {
  const done = students.filter((s) => s.onboarding_step === 'done').length
  const plans = ['free', 'pro', 'premium'].map((p) => `${students.filter((s) => s.plan === p).length} ${p}`).join(', ')
  const last14 = signups.slice(-14)
  const max = Math.max(1, ...last14.map((d) => d.signups))
  const totalCost = costs.reduce((a, c) => a + Number(c.cost_pkr || 0), 0)
  return (
    <div className="stack-m">
      <div className="admin-stats">
        <Stat n={students.length} label="students" />
        <Stat n={`${students.length ? Math.round((100 * done) / students.length) : 0}%`} label={`finished onboarding (${done})`} />
        <Stat n={pkr(totalCost)} label="AI cost, last 30 days" />
        <Stat n={pending} label="opportunities to check" />
        <Stat n={failures} label="recent failed runs" />
      </div>
      <p className="small muted" style={{ margin: 0 }}>Plans: {plans}</p>

      <section className="card stack-s">
        <h3 style={{ margin: 0 }}>Sign-ups per day <span className="small muted">(last 14 days with sign-ups, Pakistan time)</span></h3>
        {last14.length === 0 ? <p className="muted small">No sign-ups yet.</p> : (
          <div className="admin-bars" role="table" aria-label="Sign-ups per day">
            {last14.map((d) => (
              <div key={d.day} className="admin-bar" role="row">
                <span className="small" role="cell">{formatDate(d.day)}</span>
                <span className="bar" role="cell" aria-label={`${d.signups} sign-ups, ${d.finished_onboarding} finished onboarding`}>
                  <i style={{ width: `${(100 * d.signups) / max}%` }} />
                  <i className="done" style={{ width: `${(100 * d.finished_onboarding) / max}%` }} />
                </span>
                <span className="small num" role="cell">{d.signups} <span className="muted">/ {d.finished_onboarding} done</span></span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card stack-s">
        <h3 style={{ margin: 0 }}>AI runs and cost per feature <span className="small muted">(last 30 days)</span></h3>
        {costs.length === 0 ? <p className="muted small">No AI runs yet.</p> : (
          <div className="table-wrap">
            <table className="admin-table">
              <thead><tr><th>Feature</th><th>Runs</th><th>Success</th><th>Failed</th><th>Blocked by limit</th><th>Avg time</th><th>Cost</th><th>Per success</th><th>Students</th></tr></thead>
              <tbody>
                {costs.map((c) => (
                  <tr key={c.feature}>
                    <td><code>{c.feature}</code></td><td className="num">{c.runs}</td>
                    <td className="num">{c.success_pct ?? '—'}{c.success_pct !== null && '%'}</td>
                    <td className="num">{c.failed}</td><td className="num">{c.blocked_by_limit}</td>
                    <td className="num">{c.avg_latency_ms ? `${(c.avg_latency_ms / 1000).toFixed(1)} s` : '—'}</td>
                    <td className="num">{pkr(c.cost_pkr)}</td><td className="num">{c.pkr_per_successful_run !== null ? pkr(c.pkr_per_successful_run) : '—'}</td>
                    <td className="num">{c.students}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Students({ students, onChanged }: { students: Student[]; onChanged: () => void }) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ id: string; text: string; ok: boolean } | null>(null)
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? students.filter((s) => [s.email, s.full_name, s.university].some((x) => (x || '').toLowerCase().includes(t))) : students
  }, [students, q])

  async function setPlan(s: Student, plan: string) {
    if (!supabase || plan === s.plan) return
    setBusy(s.id)
    setMsg(null)
    const { error } = await supabase.rpc('admin_set_plan', { p_user: s.id, p_plan: plan })
    setBusy('')
    if (error) { setMsg({ id: s.id, text: rpcMessage(error), ok: false }); return }
    setMsg({ id: s.id, text: `Plan changed to ${plan}.`, ok: true })
    onChanged()
  }

  return (
    <div className="stack-m">
      <label className="field" style={{ maxWidth: 360 }}>
        <span className="label">Search by email, name or university</span>
        <input className="inp" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" />
      </label>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="admin-table">
          <thead><tr><th>Student</th><th>University</th><th>Plan</th><th>Onboarding</th><th>Signed up</th><th>Last sign-in</th><th>AI runs (month)</th><th>Cost (month)</th><th>Tracker</th></tr></thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id}>
                <td><b>{s.full_name || '—'}</b>{s.is_admin && <span className="chip teal" style={{ fontSize: 10, marginLeft: 6 }}>admin</span>}<br /><span className="small muted">{s.email}</span></td>
                <td className="small">{s.university || '—'}</td>
                <td>
                  <label className="sr-only" htmlFor={`plan-${s.id}`}>Plan for {s.email}</label>
                  <select id={`plan-${s.id}`} className="inp admin-plan" value={s.plan} disabled={busy === s.id} onChange={(e) => void setPlan(s, e.target.value)}>
                    <option value="free">Free</option><option value="pro">Pro</option><option value="premium">Premium</option>
                  </select>
                  {msg?.id === s.id && <div className="small" role="status" style={{ color: msg.ok ? 'var(--teal-d)' : 'var(--coral-d)' }}>{msg.text}</div>}
                </td>
                <td className="small">{s.onboarding_step === 'done' ? '✓ Done' : s.onboarding_step || '—'}</td>
                <td className="small">{dt(s.signed_up_at)}</td><td className="small">{dt(s.last_sign_in_at)}</td>
                <td className="num">{s.ai_runs_this_month}{s.failed_runs_this_month > 0 && <span className="small" style={{ color: 'var(--coral-d)' }}> ({s.failed_runs_this_month} failed)</span>}</td>
                <td className="num small">{pkr(s.cost_pkr_this_month)}</td><td className="num">{s.applications}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={9} className="muted small">No students match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Review({ cands, onDone }: { cands: Candidate[]; onDone: (id: string) => void }) {
  if (cands.length === 0) {
    return <div className="card"><b>Nothing to review.</b> <span className="muted">The scout runs on Mondays and Thursdays at 10 AM; new finds appear here.</span></div>
  }
  return (
    <div className="stack-m">
      <p className="small muted" style={{ margin: 0 }}>Open each link and check the opening is real and still open before approving. Approved items go live for students straight away, marked as verified.</p>
      {cands.map((c) => <CandidateCard key={c.id} c={c} onDone={() => onDone(c.id)} />)}
    </div>
  )
}

function CandidateCard({ c, onDone }: { c: Candidate; onDone: () => void }) {
  const [checked, setChecked] = useState(false)
  const [note, setNote] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rules = [
    c.min_cgpa ? `CGPA ${c.min_cgpa}+` : null,
    c.degrees?.length ? c.degrees.join(', ') : null,
    c.grad_years?.length ? `Graduating ${c.grad_years.join(', ')}` : null,
    c.gender_rule !== 'any' ? c.gender_rule.replace('_', ' ') : null,
    c.nationality_rule,
  ].filter(Boolean)

  async function approve() {
    if (!supabase) return
    setBusy(true); setError('')
    const { error: err } = await supabase.rpc('approve_opportunity_candidate', { p_id: c.id, p_checked: checked, p_note: note.trim() || null })
    setBusy(false)
    if (err) { setError(rpcMessage(err)); return }
    onDone()
  }
  async function reject() {
    if (!supabase) return
    if (!reason.trim()) { setError('Add a short reason, e.g. “Closed” or “Not for students”.'); return }
    setBusy(true); setError('')
    const { error: err } = await supabase.rpc('reject_opportunity_candidate', { p_id: c.id, p_reason: reason.trim() })
    setBusy(false)
    if (err) { setError(rpcMessage(err)); return }
    onDone()
  }

  return (
    <article className="card stack-s cand">
      <div className="row between" style={{ alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="chip line" style={{ fontSize: 11 }}>{c.kind.replace('_', ' ')}</span>
            {c.ai_confidence !== null && <span className="chip line" style={{ fontSize: 11 }}>AI confidence {Math.round(Number(c.ai_confidence) * 100)}%</span>}
            {c.source_name && <span className="small muted">from {c.source_name}</span>}
          </div>
          <h3 style={{ margin: '4px 0 0' }}>{c.title}</h3>
          <span className="muted">{c.organisation}{c.city ? `, ${c.city}` : ''}{c.remote ? ', Remote' : ''}</span>
        </div>
        <span className="small"><b>{c.deadline ? `Deadline ${formatDate(c.deadline)}` : 'No deadline given'}</b></span>
      </div>
      {c.description && <p className="small" style={{ margin: 0 }}>{c.description}</p>}
      <blockquote className="cand-evidence"><span className="small muted">Words on the page showing it’s open:</span><br />“{c.evidence}”</blockquote>
      {rules.length > 0 && <span className="small">Eligibility: {rules.join(', ')}</span>}
      <div className="row small" style={{ gap: 14, flexWrap: 'wrap' }}>
        <a href={c.apply_url} target="_blank" rel="noopener noreferrer">Apply link ↗</a>
        <a href={c.source_url} target="_blank" rel="noopener noreferrer">Page it was found on ↗</a>
      </div>

      {!rejecting ? (
        <div className="stack-s cand-actions">
          <label className="row small" style={{ gap: 8 }}>
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            I opened the link and it’s real and still open
          </label>
          <input className="inp" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Approval note (optional)" />
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn pri sm" onClick={() => void approve()} disabled={busy || !checked}>{busy ? <><span className="spinner" /> Saving…</> : 'Approve'}</button>
            <button type="button" className="btn sm" onClick={() => { setRejecting(true); setError('') }} disabled={busy}>Reject…</button>
          </div>
        </div>
      ) : (
        <div className="stack-s cand-actions">
          <input className="inp" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why? e.g. Closed, duplicate, not for students" aria-label="Reason for rejecting" autoFocus />
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn sm cor" onClick={() => void reject()} disabled={busy}>{busy ? <><span className="spinner" /> Saving…</> : 'Reject'}</button>
            <button type="button" className="btn ghost sm" onClick={() => { setRejecting(false); setError('') }} disabled={busy}>Cancel</button>
          </div>
        </div>
      )}
      {error && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{error}</span>}
    </article>
  )
}

function isClosed(deadline: string | null): boolean {
  return Boolean(deadline && deadline < todayPk())
}

function Opportunities({ opps, onChange }: { opps: Opp[]; onChange: (id: string, ch: Partial<Opp>) => void }) {
  const [show, setShow] = useState<'unverified' | 'all'>('unverified')
  const open = opps.filter((o) => !isClosed(o.deadline))
  const list = show === 'unverified' ? open.filter((o) => !o.verified) : opps
  const verifiedOpen = open.filter((o) => o.verified).length
  return (
    <div className="stack-m">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <p className="small muted" style={{ margin: 0 }}>
          {open.length} open, {verifiedOpen} verified, {open.length - verifiedOpen} still to check. Students see unverified ones with a “Not yet verified” label.
        </p>
        <div className="seg" role="group" aria-label="Show">
          <button type="button" className={show === 'unverified' ? 'on' : ''} aria-pressed={show === 'unverified'} onClick={() => setShow('unverified')}>To check</button>
          <button type="button" className={show === 'all' ? 'on' : ''} aria-pressed={show === 'all'} onClick={() => setShow('all')}>All</button>
        </div>
      </div>
      {list.length === 0 ? (
        <div className="card"><b>{show === 'unverified' ? 'Everything open is verified.' : 'No opportunities yet.'}</b></div>
      ) : list.map((o) => <OppCard key={o.id} o={o} onChange={(ch) => onChange(o.id, ch)} />)}
    </div>
  )
}

function OppCard({ o, onChange }: { o: Opp; onChange: (ch: Partial<Opp>) => void }) {
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const closed = isClosed(o.deadline)
  const days = o.deadline ? daysLeft(o.deadline) : null
  const rules = [
    o.min_cgpa ? `CGPA ${o.min_cgpa}+` : null,
    o.degrees?.length ? o.degrees.join(', ') : null,
    o.grad_years?.length ? `Graduating ${o.grad_years.join(', ')}` : null,
    o.gender_rule !== 'any' ? o.gender_rule.replace('_', ' ') : null,
    o.nationality_rule,
  ].filter(Boolean)

  async function setVerified(v: boolean) {
    if (!supabase) return
    setBusy(true); setError('')
    const changes = v ? { verified: true, last_checked: todayPk() } : { verified: false }
    const { data, error: err } = await supabase.from('opportunities').update(changes).eq('id', o.id).select('id')
    setBusy(false)
    if (err || !data?.length) { console.error('Updating opportunity failed', err); setError('That didn’t save. Check you’re signed in as an admin and try again.'); return }
    onChange(changes)
    setChecked(false)
  }

  return (
    <article className={`card stack-s cand${o.verified ? ' is-verified' : ''}`}>
      <div className="row between" style={{ alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span className="chip line" style={{ fontSize: 11 }}>{o.kind.replace('_', ' ')}</span>
            {o.verified ? <span className="chip mint" style={{ fontSize: 11 }}>✓ Verified{o.last_checked ? ` ${formatDate(o.last_checked)}` : ''}</span> : <span className="chip line warn-chip" style={{ fontSize: 11 }}>Not yet verified</span>}
            {o.is_sample && <span className="chip sample" style={{ fontSize: 11 }}>Sample</span>}
            {closed && <span className="chip line" style={{ fontSize: 11 }}>Closed</span>}
          </div>
          <h3 style={{ margin: '4px 0 0' }}>{o.title}</h3>
          <span className="muted">{o.organisation}{o.city ? `, ${o.city}` : ''}{o.remote ? ', Remote' : ''}</span>
        </div>
        <span className="small" style={days !== null && days >= 0 && days <= 3 ? { color: 'var(--coral-d)', fontWeight: 700 } : undefined}>
          {o.deadline ? `Deadline ${formatDate(o.deadline)}${days !== null && days >= 0 ? `, ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} left`}` : ''}` : 'No deadline given'}
        </span>
      </div>
      {rules.length > 0 && <span className="small">Eligibility: {rules.join(', ')}</span>}
      <div className="row small" style={{ gap: 14, flexWrap: 'wrap' }}>
        <a href={o.apply_url} target="_blank" rel="noopener noreferrer">Apply link ↗</a>
        {o.source_url && o.source_url !== o.apply_url && <a href={o.source_url} target="_blank" rel="noopener noreferrer">Source page ↗</a>}
      </div>
      {!closed && (
        <div className="stack-s cand-actions">
          {o.verified ? (
            <div><button type="button" className="btn ghost sm" onClick={() => void setVerified(false)} disabled={busy}>{busy ? <><span className="spinner" /> Saving…</> : 'Mark as not verified'}</button></div>
          ) : (
            <>
              <label className="row small" style={{ gap: 8 }}>
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                I opened the link: it’s real, still open, and the details above match
              </label>
              <div><button type="button" className="btn pri sm" onClick={() => void setVerified(true)} disabled={busy || !checked}>{busy ? <><span className="spinner" /> Saving…</> : 'Mark verified'}</button></div>
            </>
          )}
        </div>
      )}
      {!o.verified && !closed && <span className="small muted">Wrong details or not real? Fix or delete it in Supabase. Table Editor → opportunities.</span>}
      {error && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{error}</span>}
    </article>
  )
}

function Failures({ rows }: { rows: Failed[] }) {
  if (rows.length === 0) return <div className="card"><b>No failed runs.</b> <span className="muted">Nice.</span></div>
  return (
    <div className="card table-wrap" style={{ padding: 0 }}>
      <table className="admin-table">
        <thead><tr><th>When</th><th>Feature</th><th>Student</th><th>Code</th><th>What went wrong</th><th>Time</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="small">{dt(r.created_at)}</td><td><code>{r.feature}</code></td>
              <td className="small">{r.email || '(scheduled job)'}</td><td className="small">{r.error_code || '—'}</td>
              <td className="small admin-err">{r.error_message || '—'}</td>
              <td className="num small">{r.latency_ms ? `${(r.latency_ms / 1000).toFixed(1)} s` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function VentSafety({ rows }: { rows: VentDay[] }) {
  const days = [...new Set(rows.map((r) => r.day))]
  const get = (day: string, label: string) => rows.find((r) => r.day === day && r.safety_label === label)?.messages ?? 0
  const crisisDays = days.filter((d) => get(d, 'crisis') > 0).length
  return (
    <div className="stack-m">
      <p className="small muted" style={{ margin: 0 }}>Counts of students’ vent messages by the safety check’s label. The words themselves are never shown here.</p>
      {crisisDays > 0 && <div className="card tint small"><b>{crisisDays} day{crisisDays === 1 ? '' : 's'} with a crisis-labelled message.</b> Students were shown helplines with the reply.</div>}
      {days.length === 0 ? <div className="card"><span className="muted">No vent messages yet.</span></div> : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="admin-table">
            <thead><tr><th>Day</th><th>OK</th><th>Distress</th><th>Crisis</th></tr></thead>
            <tbody>
              {days.map((d) => (
                <tr key={d}>
                  <td className="small">{formatDate(d)}</td><td className="num">{get(d, 'ok')}</td>
                  <td className="num">{get(d, 'distress')}</td>
                  <td className="num" style={get(d, 'crisis') ? { color: 'var(--coral-d)', fontWeight: 700 } : undefined}>{get(d, 'crisis')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
