// The "Leave this page?" dialog, the tab-close warning and the link guard for useUnsavedWork (src/lib/unsavedWork.ts).
// It must be mounted before <ViewTransitionLinks />, so its click handler runs first.
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { currentUnsavedMessage, hasUnsavedWork, registerLeaveDialog } from '../lib/unsavedWork'

export default function LeaveGuard() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const here = useRef(pathname)
  here.current = pathname
  const [pending, setPending] = useState<(() => void) | null>(null)
  const dlg = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    registerLeaveDialog((go) => setPending(() => go))
    const onUnload = (e: BeforeUnloadEvent) => { if (hasUnsavedWork()) { e.preventDefault(); e.returnValue = '' } }
    const onClick = (e: MouseEvent) => {
      if (!hasUnsavedWork() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.origin !== location.origin) return
      if (a.pathname === here.current) return // same page (a #section): nothing is lost
      e.preventDefault(); e.stopImmediatePropagation()
      const to = a.pathname + a.search + a.hash
      setPending(() => () => navigate(to))
    }
    window.addEventListener('beforeunload', onUnload)
    document.addEventListener('click', onClick, true)
    return () => { registerLeaveDialog(null); window.removeEventListener('beforeunload', onUnload); document.removeEventListener('click', onClick, true) }
  }, [navigate])

  // open / close the native dialog (it traps focus and closes on Escape)
  useEffect(() => {
    const d = dlg.current
    if (!d) return
    if (pending && !d.open) d.showModal()
    if (!pending && d.open) d.close()
  }, [pending])

  if (!pending) return <dialog ref={dlg} className="leave-dlg" />
  const go = pending
  return (
    <dialog ref={dlg} className="leave-dlg" aria-labelledby="leave-h" onCancel={(e) => { e.preventDefault(); setPending(null) }}>
      <h2 id="leave-h" style={{ fontSize: 20, margin: 0 }}>Leave this page?</h2>
      <p style={{ margin: '8px 0 16px' }}>{currentUnsavedMessage() ?? 'You have work on this page that isn’t saved yet.'} If you leave now, it will be lost.</p>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <button type="button" className="btn pri" onClick={() => setPending(null)} autoFocus>Stay on this page</button>
        <button type="button" className="btn" onClick={() => { setPending(null); const f = go; window.setTimeout(f, 0) }}>Leave anyway</button>
      </div>
    </dialog>
  )
}
