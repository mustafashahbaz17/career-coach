// Wraps a Premium-only tool. Students on Free or Pro see what the tool does and an Upgrade button
// instead of the tool. (n8n also refuses these runs for other plans with limit_reached, limit 0.)
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import BaraPose from './mascot/BaraPose'

export default function PremiumGate({ what, points, children }: { what: string; points: string[]; children: ReactNode }) {
  const { profile } = useAuth()
  if (profile?.plan === 'premium') return <>{children}</>
  return (
    <div className="card stack-m premium-gate flexcol" style={{ alignItems: 'center', textAlign: 'center', padding: 'clamp(24px,4vw,40px)' }}>
      <BaraPose pose="offer" size={120} label="Coach Capy holding an offer letter" />
      <span className="chip gold">Premium</span>
      <h3 style={{ margin: 0 }}>{what} is part of the Premium plan</h3>
      <ul className="gate-points">
        {points.map((p) => <li key={p}>{p}</li>)}
      </ul>
      <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
        <Link className="btn pri" to="/pricing/upgrade">Upgrade to Premium</Link>
        <Link className="btn" to="/pricing">Compare plans</Link>
      </div>
      <span className="small muted">You’re on the {String(profile?.plan || 'free').replace(/^./, (c) => c.toUpperCase())} plan.</span>
    </div>
  )
}
