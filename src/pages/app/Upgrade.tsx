// /pricing/upgrade — change plan (demo: no payment). Reached from the Upgrade buttons on Pricing
// (/pricing/upgrade?plan=pro) and the Premium locks.
//  - Calls n8n `plan-upgrade` (PROPOSED, docs/proposed_contracts.md §7) with { plan }; n8n sets
//    profiles.plan with the service key (students can't change their own plan). Then the profile reloads.
//  - The page says clearly that it's a course demo and no payment is taken.
// Reads: profiles (via useAuth). Writes: nothing directly. Webhooks: plan-upgrade.
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import BaraPose from '../../components/mascot/BaraPose'
import BaraPeek from '../../components/mascot/BaraPeek'

const PLANS = [
  { key: 'free', name: 'Free', price: 0, line: 'Profile, quiz and career tracks, your top 7 matches, a tracker for up to 10 applications, and 2 CV reviews a month.' },
  { key: 'pro', name: 'Pro', price: 499, line: 'Your top 10 matches plus what you’re missing, an unlimited tracker, 15 CV reviews a month and a Monday digest email.' },
  { key: 'premium', name: 'Premium', price: 999, line: 'Everything in Pro, plus the timed interview simulator and help negotiating your offer.' },
] as const
type PlanKey = (typeof PLANS)[number]['key']

export default function Upgrade() {
  const { profile, refreshProfile } = useAuth()
  const [params] = useSearchParams()
  const current = (profile?.plan as PlanKey | undefined) || 'free'
  const asked = PLANS.find((p) => p.key === params.get('plan'))?.key
  const [choice, setChoice] = useState<PlanKey>(asked && asked !== current ? asked : current === 'premium' ? 'premium' : current === 'pro' ? 'premium' : 'pro')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [done, setDone] = useState<PlanKey | null>(null)

  async function change() {
    setBusy(true); setFailure(null)
    const r = await callWorkflow<{ plan: PlanKey }>('plan-upgrade', { plan: choice })
    setBusy(false)
    if (!r.ok) { setFailure(r.code === 'bad_input' ? { ...r, message: 'That plan isn’t available. Please pick another.', retryable: false } : r); return }
    await refreshProfile()
    setDone(r.data.plan || choice)
  }

  const plan = PLANS.find((p) => p.key === choice)!
  const isDowngrade = PLANS.findIndex((p) => p.key === choice) < PLANS.findIndex((p) => p.key === current)

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Change your plan</h1>
          <p className="muted">You’re on <b>{PLANS.find((p) => p.key === current)?.name}</b>.</p>
        </div>
        <BaraPeek pose="offer" />
      </div>

      {done ? (
        <div className="card stack-m flexcol" style={{ maxWidth: 640, alignItems: 'center', textAlign: 'center' }}>
          <BaraPose pose="offer" size={120} label="Bara celebrating" />
          <h3 style={{ margin: 0 }}>You’re on {PLANS.find((p) => p.key === done)?.name} now</h3>
          <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link className="btn pri" to="/dashboard">Go to dashboard</Link>
            {done === 'premium' && <Link className="btn" to="/interview">Try interview practice</Link>}
          </div>
        </div>
      ) : (
        <div className="card stack-m" style={{ maxWidth: 720 }}>
          <div className="note gold small" role="note"><b>Demo only.</b> Career Coach is a student project: no payment is taken and no card is needed. Prices are estimates.</div>
          <fieldset className="stack-s" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label">Choose a plan</legend>
            {PLANS.map((p) => (
              <label key={p.key} className={`plan-pick${choice === p.key ? ' on' : ''}`}>
                <input type="radio" name="plan" value={p.key} checked={choice === p.key} onChange={() => setChoice(p.key)} />
                <span className="stack-s" style={{ flex: 1 }}>
                  <span className="row between" style={{ gap: 8 }}><b>{p.name}{p.key === current && <span className="chip teal" style={{ fontSize: 11, marginLeft: 8 }}>Current</span>}</b><span className="num">PKR {p.price.toLocaleString()}<span className="small muted">/month</span></span></span>
                  <span className="small muted">{p.line}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {isDowngrade && choice !== current && <span className="small">Moving down keeps your data. Features outside {plan.name} are locked until you switch back.</span>}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn pri" onClick={() => void change()} disabled={busy || choice === current}>
              {busy ? <><span className="spinner" /> Switching…</> : choice === current ? 'This is your plan' : `Switch to ${plan.name}`}
            </button>
            <Link className="btn ghost" to="/pricing">Compare plans</Link>
          </div>
          {failure && <ErrorNotice failure={failure} onRetry={() => void change()} retrying={busy} onDismiss={() => setFailure(null)} />}
        </div>
      )}
    </div>
  )
}
