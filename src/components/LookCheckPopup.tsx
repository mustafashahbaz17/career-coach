// The Outfit & Photo Check pop-up, built the same way as the Vent one (VentDock): a round button in the bottom-right corner
// (just above the Vent button, with a small Pro label on it) that opens a small panel right on the page. Escape or × closes it and
// focus returns to the button. Opening it closes the Vent panel, and the other way round, so they never sit on top of each other.
// The panel is unmounted when closed, so the camera is turned off and the photo is gone. Same checker as the page /look-check.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import OutfitCheck from './OutfitCheck'
import ProGate from './ProGate'
import Icon from './Icon'

export const LOOK_CHECK_POINTS = [
  'A polite checklist review of your interview outfit or LinkedIn photo',
  'Your photo is checked by AI and never saved',
  'Pro: 10 checks a month. Premium: 30.',
]
export const DOCK_EVENT = 'cc:dock-open'

export default function LookCheckDock() {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  function show() { window.dispatchEvent(new CustomEvent(DOCK_EVENT, { detail: 'look' })); setOpen(true) }
  function hide() { setOpen(false); btnRef.current?.focus() }

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => panelRef.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus() } }
    window.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', onKey) }
  }, [open])

  // If the Vent panel opens, this one closes
  useEffect(() => {
    const onDock = (e: Event) => { if ((e as CustomEvent).detail !== 'look') setOpen(false) }
    window.addEventListener(DOCK_EVENT, onDock)
    return () => window.removeEventListener(DOCK_EVENT, onDock)
  }, [])

  return (
    <>
      <button ref={btnRef} type="button" className={`vdock-btn oc-dock-btn${open ? ' on' : ''}`} onClick={open ? hide : show}
        aria-expanded={open} aria-controls="look-dock" aria-label={open ? 'Close Outfit and Photo Check' : 'Open Outfit and Photo Check, a Pro feature'}>
        {open
          ? <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          : <span className="oc-dock-ico" aria-hidden="true"><Icon name="camera" /></span>}
        {!open && <span className="pro-pill oc-dock-pro" aria-hidden="true">Pro</span>}
        {!open && <span className="vdock-btn-t" aria-hidden="true">Check my outfit</span>}
      </button>

      {open && (
        <section ref={panelRef} id="look-dock" className="vdock oc-dock" role="dialog" aria-modal="false" aria-labelledby="look-dock-h" tabIndex={-1}>
          <header className="vdock-head">
            <div>
              <h2 id="look-dock-h">Outfit &amp; Photo Check <span className="pro-pill">Pro</span></h2>
              <p>A kind checklist review. Your photo is never saved.</p>
            </div>
            <Link className="vdock-full" to="/look-check" onClick={() => setOpen(false)}>Full page</Link>
            <button type="button" className="vdock-x" onClick={hide} aria-label="Close Outfit and Photo Check">
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          </header>
          <div className="oc-dock-body">
            <ProGate what="Outfit & Photo Check" points={LOOK_CHECK_POINTS}><OutfitCheck /></ProGate>
          </div>
        </section>
      )}
    </>
  )
}
