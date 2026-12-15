// "Go Back" on the signed-in inner pages, in the same place on each (top left, above the page).
// Goes back one step when the last page was inside the app; otherwise to the page's parent (usually Home), so it never leaves the site.
// Asks first when the page has unsaved work (src/lib/unsavedWork.ts).
import { useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { requestLeave } from '../lib/unsavedWork'

// where each page goes back to when there is no earlier page in the app (e.g. it was opened from a bookmark)
const PARENT: Record<string, string> = {
  '/pricing/upgrade': '/pricing',
}
const HIDDEN = ['/dashboard', '/onboarding', '/admin'] // Home has nothing to go back to; onboarding is a flow; admin has its own header
const parentOf = (p: string) => PARENT[p] ?? '/dashboard'
const AUTH = ['/signin', '/signup', '/forgot-password', '/reset-password', '/onboarding']

export default function GoBack({ signedIn }: { signedIn: boolean }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const last = useRef<string | null>(null)   // the page before this one
  const cur = useRef(pathname)
  if (cur.current !== pathname) { last.current = cur.current; cur.current = pathname }

  if (!signedIn || HIDDEN.includes(pathname) || pathname === '/') return null
  const canStepBack = last.current !== null && !AUTH.includes(last.current) && last.current !== pathname
  const go = () => requestLeave(() => (canStepBack ? navigate(-1) : navigate(parentOf(pathname))))
  return (
    <div className="goback-row wrap">
      <button type="button" className="goback" onClick={go}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        Go Back
      </button>
    </div>
  )
}
