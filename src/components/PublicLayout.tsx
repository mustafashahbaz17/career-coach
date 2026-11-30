// The frame around every page except sign-in/sign-up: top bar and footer.
// Signed out: Pricing, Sign in, Get started free.
// Signed in: the tool links (main five + a More menu), the student's email and a Sign out button.
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useCardSpotlight, useScrollProgress, useScrollReveal } from '../lib/useMotion'
import Logo from './Logo'
import { homeFor, useAuth } from '../auth/AuthProvider'

// Links for signed-in students. The current page is highlighted.
// Desktop: the five main tools, then a "More" menu for the rest. Phones (flat): every link in one
// sideways-scrolling row. The Admin link only shows for admins (profiles.is_admin).
const MAIN = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/matches', label: 'Matches' },
  { to: '/tracker', label: 'Tracker' },
  { to: '/cv', label: 'CV studio' },
  { to: '/coach', label: 'Coach' },
]
const MORE = [
  { to: '/interview', label: 'Interview practice' },
  { to: '/negotiate', label: 'Negotiation help' },
  { to: '/vent', label: 'Vent space' },
  { to: '/history', label: 'History' },
  { to: '/pricing', label: 'Pricing' },
]

function AppLinks({ flat, isAdmin }: { flat?: boolean; isAdmin?: boolean }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const cls = ({ isActive }: { isActive: boolean }) => `btn sm ${isActive ? '' : 'ghost'}`
  const more = isAdmin ? [...MORE, { to: '/admin', label: 'Admin' }] : MORE

  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  if (flat) {
    return <>{[...MAIN, ...more].map((l) => <NavLink key={l.to} className={cls} to={l.to} end={l.to === '/pricing'}>{l.label}</NavLink>)}</>
  }
  const moreActive = more.some((l) => pathname === l.to || (l.to !== '/pricing' && pathname.startsWith(l.to + '/')))
  return (
    <>
      {MAIN.map((l) => <NavLink key={l.to} className={cls} to={l.to}>{l.label}</NavLink>)}
      <div className="nav-more" ref={menuRef}>
        <button type="button" className={`btn sm ${moreActive || open ? '' : 'ghost'}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
          More <span aria-hidden="true">▾</span>
        </button>
        {open && (
          <div className="nav-more-menu" role="menu">
            {more.map((l) => (
              <NavLink key={l.to} role="menuitem" className={({ isActive }) => `nav-more-item${isActive ? ' on' : ''}`} to={l.to} end={l.to === '/pricing'}>{l.label}</NavLink>
            ))}
          </div>
        )}
      </div>
    </>
  )
}

// When the address has #section (e.g. /walkthrough#cv), scroll there once the page has rendered.
// The browser tries this itself on load, but our pages render a moment later, so it would miss.
function useScrollToHash() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    let tries = 0
    let timer = 0
    const go = () => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) { el.scrollIntoView({ block: 'start' }); return }
      if (++tries < 20) timer = window.setTimeout(go, 100)
    }
    timer = window.setTimeout(go, 60)
    return () => window.clearTimeout(timer)
  }, [pathname, hash])
}

export default function PublicLayout() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [main, setMain] = useState<HTMLElement | null>(null)
  useScrollReveal(main, pathname) // fade/slide headings and cards in as they scroll into view
  useCardSpotlight() // soft glow that follows the mouse on cards
  useScrollProgress() // fills the thin orange line under the top bar as you scroll
  useScrollToHash() // opening /walkthrough#cv or /#features from another page lands on that section

  async function onSignOut() {
    await signOut()
    navigate('/signin', { replace: true })
  }

  return (
    <>
      <header className="pubnav">
        <span className="scroll-line" aria-hidden="true" />
        <Link className="brand" to={session ? homeFor(profile) : '/'} style={{ padding: 0 }}>
          <Logo />
          <span className={session ? 'desk-only' : ''}>Career Coach</span>
        </Link>
        {session && (
          <nav className="row desk-only" style={{ gap: 4, marginLeft: 18 }} aria-label="Main">
            <AppLinks isAdmin={profile?.is_admin === true} />
          </nav>
        )}
        {session && <div className="grow" />}
        {session ? (
          <>
            <span className="small muted desk-only nav-email" title="Signed in">{session.user.email}</span>
            <button className="btn sm" onClick={onSignOut}>Sign out</button>
          </>
        ) : (
          <>
            {/* On phones these are hidden (they're in the footer) so the bar fits on one line */}
            <nav className="row desk-only" style={{ gap: 2, marginLeft: 18 }} aria-label="Main">
              <a className="btn ghost sm" href="/#how">How it works</a>
              <a className="btn ghost sm" href="/#features">Features</a>
              <NavLink className={({ isActive }) => `btn sm ${isActive ? '' : 'ghost'}`} to="/walkthrough">Walkthrough</NavLink>
              <NavLink className={({ isActive }) => `btn sm ${isActive ? '' : 'ghost'}`} to="/pricing">Pricing</NavLink>
            </nav>
            <div className="grow" />
            <Link className="btn sm" to="/signin">Sign in</Link>
            <Link className="btn pri sm" to="/signup">
              <span className="desk-only">Get started free</span>
              <span className="mob-only">Start free</span>
            </Link>
          </>
        )}
      </header>
      {session && (
        <div className="mob-only blk" style={{ padding: '8px 10px 0' }}>
          <nav className="row mob-nav" style={{ gap: 4 }} aria-label="Main"><AppLinks flat isAdmin={profile?.is_admin === true} /></nav>
          <div className="small muted" style={{ padding: '4px 6px 0' }}>Signed in as <b>{session.user.email}</b></div>
        </div>
      )}

      <main ref={setMain}>
        {/* key = the page address, so each new page fades in */}
        <div className="page-fade" key={pathname}>
          <Outlet />
        </div>
      </main>

      <footer className="wrap" style={{ paddingTop: 30, paddingBottom: 40, borderTop: '1px solid var(--line)', marginTop: 48 }}>
        <div className="foot-cols">
          <div className="stack-s">
            <span className="row" style={{ gap: 8 }}><Logo /><b>Career Coach</b></span>
            <span className="small muted">A recruitment-season co-pilot for university students in Pakistan. A student project for a Generative AI course; prices are estimates.</span>
          </div>
          <div>
            <h4>Product</h4>
            <ul>
              <li><a href="/#how">How it works</a></li>
              <li><a href="/#features">Features</a></li>
              <li><Link to="/walkthrough">Walkthrough</Link></li>
              <li><Link to="/pricing">Pricing</Link></li>
            </ul>
          </div>
          <div>
            <h4>Trust</h4>
            <ul>
              <li><Link to="/privacy">Privacy</Link></li>
              <li><a href="/#trust">Our promises</a></li>
              <li><a href="/#faq">Questions</a></li>
            </ul>
          </div>
          <div>
            <h4>Account</h4>
            <ul>
              {session ? <li><Link to={homeFor(profile)}>Your dashboard</Link></li> : <>
                <li><Link to="/signup">Create an account</Link></li>
                <li><Link to="/signin">Sign in</Link></li>
              </>}
            </ul>
          </div>
        </div>
      </footer>
    </>
  )
}
