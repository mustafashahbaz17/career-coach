// /settings — opened from the gear icon in the top bar. How the site behaves and how you sign in:
// light/dark, email reminders, sign-in email, password, sign out, and deleting the account.
// (These sections used to sit on /account; the code is moved here unchanged.)
// Reads/writes: Supabase Auth (email, password). Delete account calls the delete_my_account RPC,
// which Mustafa must add to the database first (SQL in the hand-off guide).
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { friendlyAuthError, passwordProblem } from '../../auth/authErrors'
import EmailRemindersToggle from '../../components/EmailRemindersToggle'
import ThemeToggle from '../../components/ThemeToggle'

function Notice({ kind, children }: { kind: 'ok' | 'err'; children: React.ReactNode }) {
  return <div className={kind === 'ok' ? 'okbox' : 'err'} role={kind === 'ok' ? 'status' : 'alert'}>{children}</div>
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
    <form className="card stack-m" id="email" onSubmit={change} noValidate>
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
    <form className="card stack-m" id="password" onSubmit={change} noValidate>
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

function DeleteCard() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function del(e: FormEvent) {
    e.preventDefault()
    if (typed !== 'DELETE' || !supabase) return
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      console.error('Deleting account failed', error)
      setBusy(false)
      return setMsg('We couldn’t delete your account right now. Please try again, or contact the team.')
    }
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <section className="card stack-s danger-zone" id="delete" aria-label="Delete account">
      <h2 style={{ fontSize: 20 }}>Delete account</h2>
      <p className="small" style={{ margin: 0 }}>This removes your profile, matches, tracker, CVs and history for good. It can’t be undone.</p>
      {!open ? (
        <div><button type="button" className="btn sm btn-danger" onClick={() => setOpen(true)}>Delete my account…</button></div>
      ) : (
        <form className="stack-s" onSubmit={del} noValidate>
          <label className="field">
            <span className="label">Type DELETE to confirm</span>
            <input className="inp" value={typed} onChange={(e) => { setTyped(e.target.value); setMsg('') }} autoComplete="off" />
          </label>
          {msg && <Notice kind="err">{msg}</Notice>}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm btn-danger" disabled={busy || typed !== 'DELETE'}>{busy ? <><span className="spinner" /> Deleting…</> : 'Delete forever'}</button>
            <button type="button" className="btn ghost sm" onClick={() => { setOpen(false); setTyped(''); setMsg('') }}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}

export default function Settings() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function onSignOut() {
    await signOut()
    navigate('/signin', { replace: true })
  }

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)' }}>
      <div className="acct-head">
        <div className="grow" style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Settings</h1>
          <p className="muted">How the site looks, what we email you, and how you sign in. Your picture, name and plan are in <Link to="/account">My account</Link>.</p>
        </div>
      </div>

      <div className="acct-grid">
        <div className="stack-m">
          <section className="card stack-s" id="appearance" aria-label="Appearance">
            <h2 style={{ fontSize: 20 }}>Appearance</h2>
            <p className="small muted" style={{ margin: 0 }}>Switch between light and dark. The site opens in light mode until you choose dark.</p>
            <div><ThemeToggle labelled /></div>
          </section>
          <section className="card stack-s" id="reminders" aria-label="Reminders">
            <h2 style={{ fontSize: 20 }}>Reminders</h2>
            <EmailRemindersToggle />
          </section>
          <section className="card row between" aria-label="Sign out" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="small muted">Signed in on this device.</span>
            <div className="row" style={{ gap: 8 }}>
              {profile?.is_admin === true && <Link className="btn ghost sm" to="/admin">Admin</Link>}
              <button className="btn sm" onClick={onSignOut}>Sign out</button>
            </div>
          </section>
          <DeleteCard />
        </div>
        <div className="stack-m">
          <EmailCard />
          <PasswordCard />
        </div>
      </div>
    </div>
  )
}
