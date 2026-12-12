// Page transitions.
//  - <PageReveal>: wraps a page. When the address changes, the new page is uncovered from the top down (a clip reveal).
//    It does not run on the first load, and not when only the #section or ?query changes.
//  - <AuthSweep>: when you go to or from Sign in / Sign up, a green panel with Coach Capy sweeps across and uncovers the new page.
// Both are decorative and are switched off with reduced motion (see the CSS in refresh.css).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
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

export function PageReveal({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const prev = usePrevPath()
  return <div key={pathname} className={prev === null || isAuth(prev) ? 'pg' : 'pg pg-reveal'}>{children}</div>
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
