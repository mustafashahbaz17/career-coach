// /dashboard — where a student lands after onboarding.
//  - Greets them by first name and shows their plan.
//  - Profile summary (university, major, graduation year) with "Edit details" → /onboarding?edit=1.
//  - Their latest AI career tracks from `interest_results` (with reasons), or — if there are none yet —
//    the top 3 from `quiz_track_scores`.
//  - Tool cards: every tool opens its page (Premium ones show the Premium lock to other plans).
//  - "Refresh my tracks": asks the AI again (n8n onboard-tracks) using the current profile, without redoing the quiz.
//  - Email reminders switch (profiles.email_reminders) next to the profile summary.
//  - Their capybara profile picture, with a Change button (saved on the account, see lib/avatar.ts).
// Reads: profiles (own, via useAuth), interest_results (own), quiz_track_scores (own), career_tracks. Writes: nothing. Webhooks: none.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAllowance } from '../../lib/useAllowance'
import Icon, { type IconName } from '../../components/Icon'
import TrackCards, { toShownTrack, type ShownTrack } from '../../components/TrackCards'
import EmailRemindersToggle from '../../components/EmailRemindersToggle'
import BaraPose from '../../components/mascot/BaraPose'
import VentDock from '../../components/VentDock'
import ClosingSoon from '../../components/ClosingSoon'
import AvatarDialog from '../../components/avatars/AvatarDialog'
import Doodle from '../../components/Doodle'
import BaraPeek from '../../components/mascot/BaraPeek'
import LookCheckPopup from '../../components/LookCheckPopup'

const LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load your tracks. Please try again.', retryable: true }
const PLAN_LABEL: Record<string, string> = { free: 'Free plan', pro: 'Pro plan', premium: 'Premium plan' }
const YEAR_LABEL: Record<string, string> = { '1st': '1st year', '2nd': '2nd year', '3rd': '3rd year', '4th': '4th year', '5th': '5th year', graduated: 'Graduated' }

const COMING: { title: string; text: string; icon: IconName; premium?: boolean; pro?: boolean; popup?: boolean; to?: string }[] = [
  { title: 'Opportunity matches', text: 'Programmes you’re eligible for, with why you qualify and what you’re missing.', icon: 'search', to: '/matches' },
  { title: 'Tracker', text: 'Every application on one board, with deadline reminder emails.', icon: 'board', to: '/tracker' },
  { title: 'CV studio', text: 'Line-by-line rewordings for a role. You accept or reject each one.', icon: 'cv', to: '/cv' },
  { title: 'Coach', text: 'Recruitment questions, answered using your profile and tracker.', icon: 'chat', to: '/coach' },
  { title: 'Interview practice', text: 'Mock interviews by voice, with a report you can download.', icon: 'mic', premium: true, to: '/interview' },
  { title: 'Negotiation help', text: 'A polite email and talking points to ask for a better offer.', icon: 'mail', premium: true, to: '/negotiate' },
  { title: 'Outfit & Photo Check', text: 'A kind checklist review of your interview outfit or LinkedIn photo. Your photo is never saved.', icon: 'camera', pro: true, popup: true, to: '/look-check' },
  { title: 'Vent space', text: 'A private chat for rejections and pressure. Not a crisis service.', icon: 'shield', to: '/vent' },
]

export default function Dashboard() {
  const { session, profile } = useAuth()
  const uid = session?.user.id
  const [tracks, setTracks] = useState<ShownTrack[]>([])
  const [source, setSource] = useState<'ai' | 'quiz' | null>(null)
  const [when, setWhen] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const allowance = useAllowance('onboard-tracks')
  const navigate = useNavigate()
  const [lookOpen, setLookOpen] = useState(false)
  const lookRef = useRef<HTMLButtonElement>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshFailure, setRefreshFailure] = useState<WorkflowFailure | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !uid) return
    setLoading(true)
    setFailed(false)
    const [t, ir, qs] = await Promise.all([
      supabase.from('career_tracks').select('key, name, description'),
      supabase.from('interest_results').select('tracks, created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(1),
      supabase.from('quiz_track_scores').select('track_key, score').eq('user_id', uid).order('score', { ascending: false }).limit(3),
    ])
    if (t.error || ir.error || qs.error) {
      console.error('Dashboard load failed', t.error || ir.error || qs.error)
      setFailed(true)
      setLoading(false)
      return
    }
    const info = Object.fromEntries(((t.data || []) as { key: string; name: string; description: string }[]).map((x) => [x.key, x]))
    const latest = ir.data?.[0]
    const aiTracks = latest ? ((latest.tracks || []) as { track_key: string; score: number; reason?: string }[]).slice(0, 3).map((x) => toShownTrack(x, info)) : []
    if (aiTracks.length) {
      setTracks(aiTracks)
      setSource('ai')
      setWhen(new Date(latest!.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))
    } else {
      setTracks(((qs.data || []) as { track_key: string; score: number }[]).map((x) => toShownTrack(x, info)))
      setSource(qs.data?.length ? 'quiz' : null)
    }
    setLoading(false)
  }, [uid])

  useEffect(() => { void load() }, [load])

  // Asks the AI for fresh tracks and explanations from the student's current profile and saved quiz answers.
  // n8n saves the result to interest_results; we then reload it like on any visit.
  async function refreshTracks() {
    setRefreshing(true); setRefreshFailure(null)
    const r = await callWorkflow<{ tracks?: unknown[] }>('onboard-tracks', {})
    if (!r.ok) { setRefreshFailure(r); setRefreshing(false); return }
    await load()
    allowance.refresh()
    setRefreshing(false)
  }

  const firstName = String(profile?.full_name || session?.user.user_metadata?.full_name || '').split(' ')[0]
  const plan = String(profile?.plan || 'free')
  const onboarded = profile?.onboarding_step === 'done'
  const summary = [
    profile?.university as string | undefined,
    [profile?.degree, profile?.major].filter(Boolean).join(' '),
    profile?.study_year ? YEAR_LABEL[String(profile.study_year)] : '',
    profile?.grad_year ? `Graduating ${profile.grad_year}` : '',
  ].filter(Boolean) as string[]

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)' }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Hi{firstName ? `, ${firstName}` : ''}</h1>
          <p className="muted">What’s closing soon, your career tracks and your tools.</p>
        </div>
        <Link to="/pricing" className={`chip ${plan === 'premium' ? 'gold' : plan === 'pro' ? 'teal' : 'line'}`} title="See plans">
          {PLAN_LABEL[plan] || plan}
        </Link>
        <BaraPeek pose="hello" />
      </div>

      {onboarded && <ClosingSoon />}

      {!onboarded && (
        <div className="card warn row between" style={{ marginBottom: 18 }}>
          <span><b>Finish setting up:</b> add your details and take the interest quiz to get your career tracks.</span>
          <Link className="btn pri sm" to="/onboarding">Continue</Link>
        </div>
      )}

      <div className="stack-l">
        {/* Profile summary */}
        <section className="card row between" aria-label="Your profile">
          <AvatarDialog size={64} />
          <div className="stack-s grow profile-sum">
            <span className="label">Your profile</span>
            {summary.length ? (
              <div className="row" style={{ gap: 8 }}>{summary.map((s) => <span key={s} className="chip" style={{ whiteSpace: 'normal', maxWidth: '100%' }}>{s}</span>)}</div>
            ) : (
              <span className="small muted">No details yet.</span>
            )}
          </div>
          <Link className="btn sm" to={onboarded ? '/onboarding?edit=1' : '/onboarding'}>Edit details</Link>
          <div className="dash-reminders"><EmailRemindersToggle /></div>
        </section>

        {/* Career tracks */}
        <section className="stack-m" aria-label="Your career tracks">
          <div className="sec-title">
            <div>
              <h2>Your career tracks</h2>
              {source === 'ai' && <p className="small muted">With personal explanations, written {when}</p>}
              {source === 'quiz' && <p className="small muted">Based on your quiz answers. Personal explanations will appear once our AI has looked at your answers.</p>}
            </div>
            {onboarded && (
              <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="btn sm" onClick={() => void refreshTracks()} disabled={refreshing || allowance.left === 0}
                  title="Update your tracks and explanations using your current profile and quiz answers">
                  {refreshing ? <><span className="spinner" /> Refreshing…</> : 'Refresh my tracks'}
                </button>
                <Link className="btn sm ghost" to="/history">See history</Link>
              </div>
            )}
          </div>
          {onboarded && allowance.left !== null && !allowance.loading && (
            <p className="small muted" style={{ margin: '-4px 0 0' }}>
              {allowance.left === 0
                ? 'You’ve used all your track refreshes this month.'
                : `Updates your tracks from your latest profile. ${allowance.left} of ${allowance.limit} refreshes left this month.`}
            </p>
          )}
          {refreshFailure && <ErrorNotice failure={refreshFailure} onRetry={() => void refreshTracks()} retrying={refreshing} onDismiss={() => setRefreshFailure(null)} />}
          {loading ? (
            <div className="card row" role="status"><span className="spinner" /><span className="muted">Loading your tracks…</span></div>
          ) : failed ? (
            <ErrorNotice failure={LOAD_FAILED} onRetry={load} />
          ) : tracks.length ? (
            <TrackCards tracks={tracks} />
          ) : (
            <div className="card stack-s" style={{ textAlign: 'center', padding: '24px 18px', alignItems: 'center' }}>
              <BaraPose pose="hello" size={110} className="center" />
              <b>No career tracks yet</b>
              <p className="small muted">Take the interest quiz and your top 3 tracks will show up here.</p>
              <div><Link className="btn pri sm" to="/onboarding">Take the quiz</Link></div>
              <Doodle text="start here" />
            </div>
          )}
        </section>

        {/* Tools: a grid of tiles; each tile opens its page */}
        <section className="stack-m" aria-labelledby="tools-h">
          <h2 id="tools-h">Your tools</h2>
          <ul className="tool-tiles">
            {COMING.map((c) => (
              <li key={c.title}>
                {c.popup ? (
                  // opens the pop-up; on a phone it goes to the full page instead, since a camera is awkward in a pop-up
                  <button ref={lookRef} type="button" className="tool-tile tool-btn" aria-haspopup="dialog"
                    onClick={() => (window.matchMedia('(max-width: 700px)').matches ? navigate(c.to!) : setLookOpen(true))}>
                    <Icon name={c.icon} />
                    <b>{c.title}</b>
                    <span className="small muted">{c.text}</span>
                    <span className="tool-tag">Pro</span>
                  </button>
                ) : c.to ? (
                  <Link to={c.to} className="tool-tile">
                    <Icon name={c.icon} />
                    <b>{c.title}</b>
                    <span className="small muted">{c.text}</span>
                    {c.premium && <span className="tool-tag">Premium</span>}
                  </Link>
                ) : (
                  <div className="tool-tile" aria-disabled="true">
                    <Icon name={c.icon} />
                    <b>{c.title}</b>
                    <span className="small muted">{c.text}</span>
                    <span className="tool-tag">Coming soon</span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <LookCheckPopup open={lookOpen} onClose={() => setLookOpen(false)} returnFocus={lookRef} />
      <VentDock />
    </div>
  )
}
