// The three plans as cards (Free, Pro, Premium), side by side on wide screens and stacked on phones.
// Used on the landing page (#plans) and on /pricing.
// The monthly numbers are read from `plan_limits` (readable by visitors too, supabase/05_public_plan_limits.sql),
// so they always match what n8n enforces. 0 in plan_limits = not on that plan, shown as "—".
// Reads: plan_limits. Writes: nothing. Webhooks: none.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export type PlanKey = 'free' | 'pro' | 'premium'
export const PLANS: { key: PlanKey; name: string; price: number }[] = [
  { key: 'free', name: 'Free', price: 0 },
  { key: 'pro', name: 'Pro', price: 499 },
  { key: 'premium', name: 'Premium', price: 999 },
]
const RECOMMENDED: PlanKey = 'pro'

// What each plan includes (not counted per month), in plan order
const INCLUDED: { label: string; v: [string, string, string] }[] = [
  { label: 'Profile, interest quiz and career tracks', v: ['✓', '✓', '✓'] },
  { label: 'Matches you’re eligible for', v: ['Top 7', 'Top 10 matches, with what you’re missing', 'Top 10 matches, with what you’re missing'] },
  { label: 'Application tracker', v: ['Up to 10', 'Unlimited', 'Unlimited'] },
  { label: 'Deadline reminder emails', v: ['✓', '✓', '✓'] },
  { label: 'Monday digest email', v: ['—', '✓', '✓'] },
]

// Monthly limits from plan_limits, in display order, with friendly names
const LIMIT_ROWS: [string, string][] = [
  ['cv-review', 'CV reviews'],
  ['coach-message', 'Coach messages'],
  ['interview-voice', 'Voice interview practice'],
  ['outfit-check', 'Outfit and photo checks'],
  ['negotiation-draft', 'Negotiation email drafts'],
  ['vent-message', 'Vent space messages'],
  ['linkedin-import', 'LinkedIn imports'],
  ['cv-import', 'CV imports'],
  ['onboard-tracks', 'Career track reports'],
  ['opportunity-matches', 'Match refreshes'],
]

type Limits = Record<PlanKey, Record<string, number>>

export default function PlanCards({ current, signedIn }: { current?: PlanKey | null; signedIn: boolean }) {
  const [limits, setLimits] = useState<Limits | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>('loading')

  const load = useCallback(async () => {
    if (!supabase) { setState('failed'); return }
    setState('loading')
    const { data, error } = await supabase.from('plan_limits').select('plan, feature, monthly_limit')
    if (error || !data?.length) { if (error) console.error('Loading plan_limits failed', error); setState('failed'); return }
    const l: Limits = { free: {}, pro: {}, premium: {} }
    for (const r of data as { plan: PlanKey; feature: string; monthly_limit: number }[]) if (l[r.plan]) l[r.plan][r.feature] = r.monthly_limit
    setLimits(l)
    setState('ok')
  }, [])
  useEffect(() => { void load() }, [load])

  const rows = limits ? LIMIT_ROWS.filter(([f]) => PLANS.some((p) => f in limits[p.key])) : []

  return (
    <div className="plan-cards">
      {PLANS.map((p, i) => {
        const isCurrent = current === p.key
        const rec = p.key === RECOMMENDED
        return (
          <article key={p.key} className={`plan-card hand plan-${p.key}${rec ? ' rec' : ''}`} aria-labelledby={`plan-${p.key}`} aria-current={isCurrent ? 'true' : undefined}>
            <div className="plan-card-head">
              <div className="plan-card-name">
                <h3 id={`plan-${p.key}`}>{p.name}</h3>
                {rec && <span className="plan-badge">Recommended</span>}
                {isCurrent && <span className="plan-badge yours">Your plan</span>}
              </div>
              <p className="plan-price"><b className="num">PKR {p.price.toLocaleString()}</b><span> / month{p.price > 0 ? ', est.' : ''}</span></p>
            </div>

            <ul className="plan-list" aria-label={`${p.name} includes`}>
              {INCLUDED.map((r) => (
                <li key={r.label}><span>{r.label}</span><b>{r.v[i]}</b></li>
              ))}
            </ul>

            <div className="plan-month">
              <h4>Each month</h4>
              {state === 'loading' && <p className="small muted" role="status">Loading the monthly limits…</p>}
              {state === 'failed' && (
                <p className="small muted">We couldn’t load the monthly limits just now. <button className="linkish" onClick={load}>Try again</button></p>
              )}
              {rows.length > 0 && (
                <ul className="plan-list" aria-label={`${p.name} monthly limits`}>
                  {rows.map(([f, label]) => {
                    const n = limits![p.key][f]
                    return <li key={f} className={n ? '' : 'off'}><span>{label}</span><b className="num">{n ? n.toLocaleString() : '—'}</b></li>
                  })}
                </ul>
              )}
            </div>

            <div className="plan-cta">
              {!signedIn ? (
                <Link className={`btn full ${rec ? 'pri' : ''}`} to="/signup">{p.key === 'free' ? 'Start free' : 'Start free, upgrade later'}</Link>
              ) : isCurrent ? (
                <button className="btn full" disabled>Current plan</button>
              ) : (
                <Link className={`btn full ${p.key === 'free' ? '' : 'pri'}`} to={`/pricing/upgrade?plan=${p.key}`}>{p.key === 'free' ? 'Switch to Free' : `Upgrade to ${p.name}`}</Link>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
