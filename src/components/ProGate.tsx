// Wraps a Pro feature (Pro and Premium students). Students on Free see what the tool does and an Upgrade button
// instead of the tool. (n8n also refuses these runs for Free with limit_reached, limit 0.)
// Copy of PremiumGate, with the plan check changed. An optional `preview` shows a soft, blurred sample behind the card.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import BaraPose from './mascot/BaraPose'

export default function ProGate({ what, points, preview, children }: { what: string; points: string[]; preview?: ReactNode; children: ReactNode }) {
  const { profile } = useAuth()
  const plan = profile?.plan
  if (plan === 'pro' || plan === 'premium') return <>{children}</>
  return (
    <div className="pro-gate-wrap">
      {preview && <div className="pro-gate-preview" aria-hidden="true">{preview}</div>}
      <div className="card stack-m premium-gate pro-gate flexcol" style={{ alignItems: 'center', textAlign: 'center', padding: 'clamp(24px,4vw,40px)' }}>
        <BaraPose pose="offer" size={120} label="Coach Capy holding an offer letter" />
        <span className="pro-pill">Pro</span>
        <h3 style={{ margin: 0 }}>{what} is part of the Pro plan</h3>
        <ul className="gate-points">
          {points.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
          <Link className="btn pri" to="/pricing/upgrade">Upgrade to Pro</Link>
          <Link className="btn" to="/pricing">Compare plans</Link>
        </div>
        <span className="small muted">You’re on the {String(plan || 'free').replace(/^./, (c) => c.toUpperCase())} plan.</span>
      </div>
    </div>
  )
}
