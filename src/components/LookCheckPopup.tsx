// The Outfit & Photo Check pop-up (Dashboard). A panel over the page, like the Vent pop-up: focus moves in, Escape or × closes it,
// and focus goes back to the tile that opened it. Same component as the page /look-check (OutfitCheck).
// Everything inside is unmounted when it closes, so the camera is turned off and the photo is gone.
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import OutfitCheck from './OutfitCheck'
import ProGate from './ProGate'

export const LOOK_CHECK_POINTS = [
  'A polite checklist review of your interview outfit or LinkedIn photo',
  'Your photo is checked by AI and never saved',
  'Pro: 10 checks a month. Premium: 30.',
]

export default function LookCheckPopup({ open, onClose, returnFocus }: { open: boolean; onClose: () => void; returnFocus?: React.RefObject<HTMLElement | null> }) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => panelRef.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    document.body.classList.add('oc-lock')
    const back = returnFocus?.current
    return () => {
      window.clearTimeout(t); window.removeEventListener('keydown', onKey); document.body.classList.remove('oc-lock')
      back?.focus()
    }
  }, [open, onClose, returnFocus])

  if (!open) return null
  return (
    <div className="oc-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panelRef} className="oc-panel" role="dialog" aria-modal="true" aria-labelledby="oc-panel-h" tabIndex={-1}>
        <header className="oc-panel-head">
          <div className="row" style={{ gap: 10 }}>
            <h2 id="oc-panel-h">Outfit &amp; Photo Check</h2>
            <span className="pro-pill">Pro</span>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <Link className="small" to="/look-check" onClick={onClose}>Full page</Link>
            <button type="button" className="vdock-x" onClick={onClose} aria-label="Close Outfit and Photo Check">
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          </div>
        </header>
        <div className="oc-panel-body">
          <ProGate what="Outfit & Photo Check" points={LOOK_CHECK_POINTS}><OutfitCheck /></ProGate>
        </div>
      </div>
    </div>
  )
}
