// Signed-in navigation as a left sidebar on wide screens (1024px and up). Links are grouped by
// what the student is doing in recruitment season. Phones and tablets keep the top bar.
import { Link, NavLink } from 'react-router-dom'
import Logo from './Logo'
import NavIcon from './NavIcon'
import CapyAvatar from './avatars/CapyAvatar'
import { avatarOf } from '../lib/avatar'
import type { Session } from '@supabase/supabase-js'

const GROUPS: { title: string; links: { to: string; label: string }[] }[] = [
  { title: 'Find openings', links: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/matches', label: 'Matches' },
    { to: '/tracker', label: 'Tracker' },
  ] },
  { title: 'Get ready', links: [
    { to: '/cv', label: 'CV studio' },
    { to: '/interview', label: 'Interview practice' },
    { to: '/look-check', label: 'Outfit & Photo Check' },
    { to: '/negotiate', label: 'Negotiation help' },
  ] },
  { title: 'Talk it through', links: [
    { to: '/coach', label: 'Coach' },
    { to: '/vent', label: 'Vent space' },
  ] },
]

const PLAN: Record<string, string> = { free: 'Free plan', pro: 'Pro plan', premium: 'Premium plan' }

type Props = { session: Session; name: string; plan?: string; isAdmin?: boolean; home: string; onLogoClick: () => void; onSignOut: () => void }

export default function SideNav({ session, name, plan, isAdmin, home, onLogoClick, onSignOut }: Props) {
  const cls = ({ isActive }: { isActive: boolean }) => `side-link${isActive ? ' on' : ''}`
  const more = [{ to: '/history', label: 'History' }, ...(isAdmin ? [{ to: '/admin', label: 'Admin' }] : [])]
  return (
    <aside className="sidenav" aria-label="Main">
      <Link className="side-brand" to={home} onClick={onLogoClick}><Logo /><span>Career Coach</span></Link>
      <nav className="side-groups">
        {GROUPS.map((g) => (
          <div key={g.title} className="side-group">
            <h2 className="side-h">{g.title}</h2>
            {g.links.map((l) => <NavLink key={l.to} className={cls} to={l.to}><NavIcon name={l.to} />{l.label}</NavLink>)}
          </div>
        ))}
        <div className="side-group">
          {more.map((l) => <NavLink key={l.to} className={cls} to={l.to}><NavIcon name={l.to} />{l.label}</NavLink>)}
        </div>
      </nav>
      <div className="side-foot">
        <NavLink className={({ isActive }) => `side-user${isActive ? ' on' : ''}`} to="/account" aria-label={`My account, signed in as ${name}`}>
          <CapyAvatar avatar={avatarOf(session)} size={36} />
          <span><b>{name}</b><small>{PLAN[plan ?? 'free'] ?? 'Free plan'}</small></span>
        </NavLink>
        <div className="side-actions">
          <NavLink className={cls} to="/settings"><NavIcon name="/settings" />Settings</NavLink>
          <button type="button" className="side-link" onClick={onSignOut}><NavIcon name="signout" />Sign out</button>
        </div>
      </div>
    </aside>
  )
}
