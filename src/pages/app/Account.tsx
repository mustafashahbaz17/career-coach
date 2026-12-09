// /account — "My account": who you're signed in as, your details, password, plan and usage, reminders.
// Reads: profiles (via useAuth), plan_limits, monthly_usage. Writes: profiles.full_name (students may edit it),
// and Supabase Auth (email, password). The plan itself is changed on /pricing/upgrade, never here.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { friendlyAuthError, passwordProblem } from '../../auth/authErrors'
import { displayName } from '../../lib/displayName'
import AvatarDialog from '../../components/avatars/AvatarDialog'
import EmailRemindersToggle from '../../components/EmailRemindersToggle'
import ThemeToggle from '../../components/ThemeToggle'
import BaraPeek from '../../components/mascot/BaraPeek'

const PLAN_NAME: Record<string, string> = { free: 'Free', pro: 'Pro', premium: 'Premium' }
const PLAN_LINE: Record<string, string> = {
  free: 'Top 7 matches, a tracker for up to 10 applications and 2 CV reviews a month.',
  pro: 'Every match, an unlimited tracker, 15 CV reviews a month and the Monday digest.',
  premium: 'Everything in Pro, plus the timed interview simulator and negotiation help.',
}
const FEATURES: [string, string][] = [
  ['cv-review', 'CV reviews'],
  ['coach-message', 'Coach messages'],
  ['interview-session', 'Interview sessions'],
  ['negotiation-draft', 'Negotiation drafts'],
]

function Notice({ kind, children }: { kind: 'ok' | 'err'; children: React.ReactNode }) {
  return <div className={kind === 'ok' ? 'okbox' : 'err'} role={kind === 'ok' ? 'status' : 'alert'}>{children}</div>
}

function NameCard() {
  const { session, profile, refreshProfile } = useAuth()
  const saved = typeof profile?.full_name === 'string' ? profile.full_name : ''
  const [name, setName] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ')
    if (!clean) return setMsg({ kind: 'err', text: 'Please enter your name.' })
    if (!supabase || !session) return
    setBusy(true); setMsg(null)
    const { error } = await supabase.from('profiles').update({ full_name: clean }).eq('id', session.user.id)
    if (error) {
      console.error('Saving name failed', error)
      setMsg({ kind: 'err', text: 'We couldn’t save your name. Please try again.' })
    } else {
      await refreshProfile()
      setName(clean)
      setMsg({ kind: 'ok', text: 'Saved. This is the name shown in the top bar.' })
    }
    setBusy(false)
  }

  return (
    <form className="card stack-m" onSubmit={save} noValidate>
      <h2 style={{ fontSize: 20 }}>Your name</h2>
      <label className="field">
        <span className="label">Full name</span>
        <input className="inp" value={name} onChange={(e) => { setName(e.target.value); setMsg(null) }} autoComplete="name" maxLength={80} />
      </label>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div><button className="btn pri sm" disabled={busy || name.trim() === saved.trim()}>{busy ? <><span className="spinner" /> Saving…</> : 'Save name'}</button></div>
    </form>
  )
}

function EmailCard() {
  const { session } = useAuth()
  const current = session?.user.email || ''
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function change(e: FormEvent) {
    e.preventDefault()
    const next = email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(next)) return setMsg({ kind: 'err', text: 'That doesn’t look like a valid email address.' })
    if (next === current.toLowerCase()) return setMsg({ kind: 'err', text: 'That’s already your email.' })
    if (!supabase) return
    setBusy(true); setMsg(null)
    const { error } = await supabase.auth.updateUser({ email: next })
    setBusy(false)
    if (error) return setMsg({ kind: 'err', text: friendlyAuthError(error) })
    setEmail('')
    setMsg({ kind: 'ok', text: `We sent a confirmation link to ${next}. Your email changes once you open it. Until then you sign in with ${current}.` })
  }

  return (
    <form className="card stack-m" onSubmit={change} noValidate>
      <h2 style={{ fontSize: 20 }}>Email</h2>
      <p>You sign in with <b>{current}</b>. Deadline reminders also go here.</p>
      <label className="field">
        <span className="label">New email (optional)</span>
        <input className="inp" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setMsg(null) }} />
      </label>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div><button className="btn sm" disabled={busy || !email.trim()}>{busy ? <><span className="spinner" /> Sending…</> : 'Change email'}</button></div>
    </form>
  )
}

function PasswordCard() {
  const { session } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function change(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    const problem = passwordProblem(next)
    if (!current) return setMsg({ kind: 'err', text: 'Enter your current password.' })
    if (problem) return setMsg({ kind: 'err', text: problem })
    if (next !== again) return setMsg({ kind: 'err', text: 'The two new passwords don’t match.' })
    if (next === current) return setMsg({ kind: 'err', text: 'Your new password must be different from your old one.' })
    if (!supabase || !session?.user.email) return
    setBusy(true)
    // Check the current password first, so someone at an unlocked laptop can't change it.
    const check = await supabase.auth.signInWithPassword({ email: session.user.email, password: current })
    if (check.error) {
      setBusy(false)
      return setMsg({ kind: 'err', text: 'Your current password isn’t right. If you forgot it, sign out and use “Forgot password”.' })
    }
    const { error } = await supabase.auth.updateUser({ password: next })
    setBusy(false)
    if (error) return setMsg({ kind: 'err', text: friendlyAuthError(error) })
    setCurrent(''); setNext(''); setAgain('')
    setMsg({ kind: 'ok', text: 'Password changed. Use the new one next time you sign in.' })
  }

  return (
    <form className="card stack-m" onSubmit={change} noValidate>
      <h2 style={{ fontSize: 20 }}>Password</h2>
      <label className="field">
        <span className="label">Current password</span>
        <input className="inp" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        <span className="label">New password (8+ characters, letters and numbers)</span>
        <input className="inp" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="field">
        <span className="label">New password again</span>
        <input className="inp" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div><button className="btn sm" disabled={busy || !current || !next || !again}>{busy ? <><span className="spinner" /> Saving…</> : 'Change password'}</button></div>
    </form>
  )
}

function PlanCard() {
  const { profile } = useAuth()
  const plan = ((profile?.plan as string | undefined) || 'free').toLowerCase()
  const [rows, setRows] = useState<{ label: string; used: number; limit: number }[] | null>(null)

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void (async () => {
      const [l, u] = await Promise.all([
        supabase!.from('plan_limits').select('feature,monthly_limit').eq('plan', plan),
        supabase!.from('monthly_usage').select('feature,runs'),
      ])
      if (!alive) return
      if (l.error || u.error) { console.error('Loading usage failed', l.error || u.error); setRows([]); return }
      const limits = new Map((l.data || []).map((r) => [r.feature as string, Number(r.monthly_limit)]))
      const used = new Map((u.data || []).map((r) => [r.feature as string, Number(r.runs)]))
      setRows(FEATURES.filter(([f]) => (limits.get(f) ?? 0) > 0).map(([f, label]) => ({ label, used: used.get(f) ?? 0, limit: limits.get(f)! })))
    })()
    return () => { alive = false }
  }, [plan])

  return (
    <section className="card stack-m" aria-label="Your plan">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row" style={{ gap: 10 }}>
          <h2 style={{ fontSize: 20 }}>Your plan</h2>
          <span className={`chip ${plan === 'premium' ? 'gold' : plan === 'pro' ? 'teal' : 'line'}`}>{PLAN_NAME[plan] || plan}</span>
        </div>
        <Link className={`btn sm ${plan === 'premium' ? '' : 'pri'}`} to={plan === 'premium' ? '/pricing' : '/pricing/upgrade'}>
          {plan === 'premium' ? 'Compare plans' : 'Upgrade'}
        </Link>
      </div>
      <p>{PLAN_LINE[plan] || ''}</p>
      {rows && rows.length > 0 && (
        <div className="stack-s">
          <b className="small">Used this month</b>
          {rows.map((r) => (
            <div key={r.label} className="acct-use">
              <span className="small">{r.label}</span>
              <span className="acct-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (r.used / r.limit) * 100)}%` }} /></span>
              <span className="small num muted">{r.used} of {r.limit}</span>
            </div>
          ))}
        </div>
      )}
      <p className="small muted">This is a course demo, so no payment is taken when you change plan.</p>
    </section>
  )
}

export default function Account() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const name = displayName(profile, session)
  const since = typeof profile?.created_at === 'string' ? new Date(profile.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : ''
  const details = [profile?.university, profile?.degree, profile?.major, profile?.city].filter((x): x is string => typeof x === 'string' && x.trim() !== '')

  async function onSignOut() {
    await signOut()
    navigate('/signin', { replace: true })
  }

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)' }}>
      <div className="acct-head">
        <AvatarDialog size={64} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>My account</h1>
          <p className="muted" style={{ overflowWrap: 'anywhere' }}>
            {name} · {session?.user.email}{since ? ` · member since ${since}` : ''}
          </p>
        </div>
        <BaraPeek pose="hello" />
      </div>

      <div className="acct-grid">
        <div className="stack-m">
          <PlanCard />
          <section className="card stack-s" aria-label="Reminders">
            <h2 style={{ fontSize: 20 }}>Reminders</h2>
            <EmailRemindersToggle />
          </section>
          <section className="card stack-s" aria-label="Appearance">
            <h2 style={{ fontSize: 20 }}>Appearance</h2>
            <p className="small muted" style={{ margin: 0 }}>Switch between light and dark. The site opens in light mode until you choose dark.</p>
            <div><ThemeToggle labelled /></div>
          </section>
          {details.length > 0 && (
            <section className="card stack-s" aria-label="Your details">
              <div className="row between"><h2 style={{ fontSize: 20 }}>Your details</h2><Link className="btn ghost sm" to="/onboarding">Update</Link></div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{details.map((d) => <span key={d} className="chip">{d}</span>)}</div>
            </section>
          )}
        </div>
        <div className="stack-m">
          <NameCard />
          <EmailCard />
          <PasswordCard />
          <section className="card row between" aria-label="Sign out" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="small muted">Signed in on this device.</span>
            <div className="row" style={{ gap: 8 }}>
              {profile?.is_admin === true && <Link className="btn ghost sm" to="/admin">Admin</Link>}
              <button className="btn sm" onClick={onSignOut}>Sign out</button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
