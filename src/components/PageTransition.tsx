// Page transitions.
//  - <ViewTransitionLinks>: clicking an ordinary link crossfades to the next page with the browser's View Transitions API.
//    The top bar stays fixed, and the page title and Coach Capy glide to their place on the next page.
//  - <PageReveal>: for every other way of arriving (back button, redirects, browsers without View Transitions) the new page
//    fades in and rises 8px. It does not run on the first load, and not when only the #section or ?query changes.
//  - <AuthSweep>: when you go to or from Sign in / Sign up, a green panel with Coach Capy sweeps across and uncovers the new page.
// Both are decorative and are switched off with reduced motion (see the CSS in refresh.css).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import BaraPose from './mascot/BaraPose'

const AUTH = ['/signin', '/signup']
const isAuth = (p: string) => AUTH.includes(p)

// the path we were on before this one (null on the very first load)
function usePrevPath() {
  const { pathname } = useLocation()
  const prev = useRef<string | null>(null)
  const was = prev.current
  useEffect(() => { prev.current = pathname }, [pathname])
  return was === pathname ? null : was
}

// true while a link click is being animated by the browser, so the fallback fade does not run on top of it
let viaViewTransition = false

export function PageReveal({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const prev = usePrevPath()
  return <div key={pathname} className={prev === null || isAuth(prev) || isAuth(pathname) || viaViewTransition ? 'pg' : 'pg pg-reveal'}>{children}</div>
}

export function ViewTransitionLinks() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const here = useRef(pathname)
  here.current = pathname
  useEffect(() => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } }
    if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.origin !== location.origin) return
      const to = a.pathname
      // same page, sign-in/sign-up (they have their own sweep) and the separate /walk landing page are left alone
      if (to === here.current || isAuth(to) || isAuth(here.current) || to.startsWith('/walk/') || to === '/walk') return
      e.preventDefault()
      viaViewTransition = true
      const t = doc.startViewTransition!(() => { flushSync(() => navigate(to + a.search + a.hash)) })
      t.finished.finally(() => { viaViewTransition = false })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [navigate])
  return null
}

export function AuthSweep() {
  const { pathname, key } = useLocation()
  const prev = usePrevPath()
  const [done, setDone] = useState<string | null>(null)
  const go = prev !== null && (isAuth(pathname) || isAuth(prev)) && prev !== pathname
  if (!go || done === key) return null
  // heading to Sign in / Sign up: the panel leaves to the right; coming back out: to the left
  return (
    <div className={`sweep ${isAuth(pathname) ? 'to-right' : 'to-left'}`} aria-hidden="true" onAnimationEnd={() => setDone(key)}>
      <div className="sweep-capy"><BaraPose pose="hello" size={150} motion="none" /></div>
    </div>
  )
}
