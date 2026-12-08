// /pricing — the three plans as one comparison table (rows = features, columns = Free / Pro / Premium).
// The monthly limits come from the `plan_limits` table through PlanTable, so the numbers always match
// what n8n actually enforces. "Upgrade to …" opens /pricing/upgrade?plan=… (demo plan change via n8n `plan-upgrade`).
// Reads: plan_limits (PlanTable), profiles.plan (own, via useAuth). Writes: nothing. Webhooks: none.
import { useAuth } from '../auth/AuthProvider'
import PlanTable, { PLANS, type PlanKey } from '../components/PlanTable'

export default function Pricing() {
  const { session, profile } = useAuth()
  const current = (session ? String(profile?.plan || 'free') : null) as PlanKey | null

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(28px,5vw,64px)' }}>
      <div className="page-head">
        <div>
          <h1>Plans</h1>
          <p>Start free. Upgrade only if you need more. Prices are early estimates we’re testing with students, and no payment is taken.</p>
        </div>
        {current && <span className="small">You’re on <b>{PLANS.find((p) => p.key === current)?.name ?? current}</b></span>}
      </div>

      <PlanTable signedIn={!!session} current={current} />

      <p className="small muted" style={{ marginTop: 22 }}>
        Limits reset on the 1st of each month. Only runs that work count: if something fails, it doesn’t use up your allowance.
        “—” means it isn’t part of that plan.
      </p>
    </div>
  )
}
