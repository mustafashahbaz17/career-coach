// Welcome splash: Bara stands by a closed door. Opening it walks him into a warm light, then the site appears.
//  - Shows once per browser session (sessionStorage). Returning in the same session goes straight to the site.
//  - The door, "Open the door", the speech bubble, "Skip" and the Escape key all enter the site.
//  - Entering (~1.5s): the door swings open, Bara walks in as a glow fills the screen, and the site fades up.
//  - Reduce motion: no animation; clicking enters immediately.
//  - Accessible: it's a modal dialog, focus starts on the main button and stays inside the splash,
//    and the site behind it is made inert until it closes.
import { useCallback, useEffect, useRef, useState } from 'react'
import Bara from './mascot/Bara'
import '../styles/splash.css'

const SEEN_KEY = 'cc-splash-seen'
const BUBBLE = 'Open the door to your future.'
// Pages people reach from an email link (confirm / reset password) shouldn't be blocked by the splash.
const SKIP_ON = ['/signin', '/reset-password']

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function shouldShowSplash(pathname: string): boolean {
  if (SKIP_ON.includes(pathname)) return false
  try {
    return sessionStorage.getItem(SEEN_KEY) !== '1'
  } catch {
    return false // storage blocked (e.g. strict privacy mode): don't risk showing it on every page
  }
}

export default function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)
  const [typed, setTyped] = useState(0)
  const [wipe, setWipe] = useState<{ x: number; y: number } | null>(null)
  const [walk, setWalk] = useState(0)
  const doorRef = useRef<HTMLButtonElement>(null)
  const baraRef = useRef<HTMLDivElement>(null)
  const ctaRef = useRef<HTMLButtonElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const chars = Array.from(BUBBLE) // emoji-safe

  // Typewriter for the speech bubble, starting after it pops in (~0.9s).
  useEffect(() => {
    if (reducedMotion()) { setTyped(chars.length); return }
    let i = 0
    let timer = 0
    const start = window.setTimeout(() => {
      timer = window.setInterval(() => {
        i += 1
        setTyped(i)
        if (i >= chars.length) clearInterval(timer)
      }, 26)
    }, 900)
    return () => { clearTimeout(start); clearInterval(timer) }
  }, [chars.length])

  const enter = useCallback(() => {
    if (leaving) return
    try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* ignore */ }
    if (reducedMotion()) { onDone(); return }
    // The glow grows from the door; Bara walks from where he stands to the door.
    const d = doorRef.current?.getBoundingClientRect()
    const b = baraRef.current?.getBoundingClientRect()
    setWipe(d ? { x: d.left + d.width / 2, y: d.top + d.height * 0.6 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 })
    if (d && b) setWalk(d.left + d.width / 2 - (b.left + b.width / 2))
    setLeaving(true)
    window.setTimeout(onDone, 1500)
  }, [leaving, onDone])

  // Focus the main button, lock page scroll, Escape = skip, keep Tab inside the splash.
  useEffect(() => {
    ctaRef.current?.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); enter() }
      if (e.key === 'Tab' && rootRef.current) {
        const f = Array.from(rootRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'))
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [enter])

  return (
    <div ref={rootRef} className={`splash ${leaving ? 'is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="splash-title">
      {/* soft drifting orange and mint circles (decorative) */}
      <div className="splash-particles" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => <span key={i} className={`p p${i + 1}`} />)}
      </div>

      <button type="button" className="splash-skip" onClick={() => enter()}>Skip</button>

      <div className="splash-stage">
        <h1 id="splash-title" className="sr-only">Welcome to Career Coach</h1>

        <div className="splash-hero">
          <button type="button" className="splash-bubble" onClick={() => enter()} aria-label={BUBBLE}>
            <span aria-hidden="true">
              <span>{chars.slice(0, typed).join('')}</span>
              <span className="ghost">{chars.slice(typed).join('')}</span>
            </span>
          </button>

          <div className="door-scene">
            <div className="bara-rise" ref={baraRef}>
              <div className="bara-walk" style={{ ['--walk' as string]: `${walk}px` }}>
                <div className="bara-idle">
                  <Bara happy={leaving} />
                </div>
              </div>
              <div className="bara-shadow" aria-hidden="true" />
            </div>

            <button ref={doorRef} type="button" className="door" onClick={() => enter()} aria-label="Open the door">
              <span className="door-glow" aria-hidden="true"><i /><i /><i /></span>
              <span className="door-leaf" aria-hidden="true">
                <span className="door-panel" /><span className="door-panel" /><span className="door-knob" />
              </span>
            </button>
          </div>
        </div>

        <button ref={ctaRef} type="button" className="splash-cta" onClick={() => enter()}>
          Open the door
        </button>
      </div>

      {wipe && <div className="splash-wipe" aria-hidden="true" style={{ ['--wx' as string]: `${wipe.x}px`, ['--wy' as string]: `${wipe.y}px` }} />}
    </div>
  )
}
