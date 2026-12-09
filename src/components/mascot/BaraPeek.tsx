// Coach Capy peeking over the line under a page's heading: he pops up when the page opens, ducks away now and then and pops back,
// tilts his head toward the mouse, and hops with a little line when clicked. Decorative (hidden from screen readers).
// Goes last inside `.page-head`. With reduced motion he just stands there, still.
import { useEffect, useRef, useState } from 'react'
import BaraPose from './BaraPose'
import type { BaraPoseName } from './baraPoses'

const LINES = ['Hi!', 'Need a hand?', 'You’ve got this.', 'Good luck!', 'Hello again!']

export default function BaraPeek({ pose = 'hello', size = 104, line }: { pose?: BaraPoseName; size?: number; line?: string }) {
  const tiltRef = useRef<HTMLDivElement>(null)
  const [hop, setHop] = useState(false)
  const [say, setSay] = useState('')
  const timers = useRef<number[]>([])

  // Head tilts a few degrees toward the mouse (not on touch screens or with reduced motion).
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(hover:hover)').matches) return
    let raf = 0
    const on = (e: PointerEvent) => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const el = tiltRef.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const dx = (e.clientX - (r.left + r.width / 2)) / window.innerWidth
        el.style.setProperty('--tilt', `${Math.max(-1, Math.min(1, dx * 2.4)) * 7}deg`)
      })
    }
    window.addEventListener('pointermove', on, { passive: true })
    return () => { window.removeEventListener('pointermove', on); cancelAnimationFrame(raf) }
  }, [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  function poke() {
    setHop(true)
    setSay(line ?? LINES[Math.floor(Math.random() * LINES.length)])
    timers.current.forEach(clearTimeout)
    timers.current = [window.setTimeout(() => setHop(false), 600), window.setTimeout(() => setSay(''), 2400)]
  }

  return (
    <div className="bara-peek" style={{ ['--peek' as string]: `${size}px` }} aria-hidden="true" onClick={poke}>
      {say && <span className="peek-say">{say}</span>}
      <div className="peek-window">
        <div className="peek-rise">
          <div className={`peek-hop${hop ? ' on' : ''}`}>
            <div className="peek-tilt" ref={tiltRef}>
              <BaraPose pose={pose} size="100%" motion="none" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
