// Plans as one comparison table: rows are features, columns are Free / Pro / Premium.
// Used on the landing page (#plans) and on /pricing.
// The monthly numbers are read from `plan_limits` (readable by visitors too, supabase/05_public_plan_limits.sql),
// so they always match what n8n enforces. The rows above them describe what each plan includes, in the
// same words the plans have always used. 0 in plan_limits = not on that plan, shown as "—".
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

// What each plan includes (not counted per month)
const INCLUDED: { label: string; v: [string, string, string] }[] = [
  { label: 'Profile, interest quiz and career tracks', v: ['✓', '✓', '✓'] },
  { label: 'Matches you’re eligible for', v: ['Top 5', 'All, with what you’re missing', 'All, with what you’re missing'] },
  { label: 'Application tracker', v: ['Up to 10', 'Unlimited', 'Unlimited'] },
  { label: 'Monday digest email', v: ['—', '✓', '✓'] },
]

// Monthly limits from plan_limits, in display order, with friendly names
const LIMIT_ROWS: [string, string][] = [
  ['cv-review', 'CV reviews'],
  ['coach-message', 'Coach messages'],
  ['interview-session', 'Interview practice sessions'],
  ['negotiation-draft', 'Negotiation email drafts'],
  ['vent-message', 'Vent space messages'],
  ['linkedin-import', 'LinkedIn imports'],
  ['cv-import', 'CV imports'],
  ['onboard-tracks', 'Career track reports'],
  ['opportunity-matches', 'Match refreshes'],
]

type Limits = Record<PlanKey, Record<string, number>>

export default function PlanTable({ current, signedIn }: { current?: PlanKey | null; signedIn: boolean }) {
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
  const cell = (n: number | undefined) => (!n ? '—' : n.toLocaleString())

  return (
    <>
    <p className="pt-hint">Swipe the table sideways to see Premium.</p>
    <div className="plan-table-wrap">
      <table className="plan-table">
        <caption className="sr-only">Plans compared: what each includes and its monthly limits</caption>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Feature</span></th>
            {PLANS.map((p) => (
              <th scope="col" key={p.key} aria-current={current === p.key ? 'true' : undefined}>
                <span className="pt-name">{p.name}</span>
                <span className="pt-price">PKR {p.price.toLocaleString()}<small> / month{p.price > 0 ? ', est.' : ''}</small></span>
                {current === p.key && <span className="pt-yours">Your plan</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {INCLUDED.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {r.v.map((v, i) => <td key={i} className={v === '—' ? 'off' : ''}>{v}</td>)}
            </tr>
          ))}
          <tr className="pt-group"><th scope="rowgroup" colSpan={4}>Each month</th></tr>
          {state === 'loading' && <tr><td colSpan={4} className="muted small" role="status">Loading the monthly limits…</td></tr>}
          {state === 'failed' && (
            <tr><td colSpan={4} className="muted small">
              We couldn’t load the monthly limits just now. <button className="linkish" onClick={load}>Try again</button>
            </td></tr>
          )}
          {rows.map(([f, label]) => (
            <tr key={f}>
              <th scope="row">{label}</th>
              {PLANS.map((p) => <td key={p.key} className={`num ${limits![p.key][f] ? '' : 'off'}`}>{cell(limits![p.key][f])}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            {PLANS.map((p) => (
              <td key={p.key}>
                {!signedIn ? (
                  <Link className={`btn sm ${p.key === 'free' ? 'pri' : ''}`} to="/signup">{p.key === 'free' ? 'Start free' : 'Start free, upgrade later'}</Link>
                ) : current === p.key ? (
                  <span className="small muted">Current plan</span>
                ) : (
                  <Link className={`btn sm ${p.key === 'free' ? '' : 'pri'}`} to={`/pricing/upgrade?plan=${p.key}`}>{p.key === 'free' ? 'Switch to Free' : `Upgrade to ${p.name}`}</Link>
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  )
}
