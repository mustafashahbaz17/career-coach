// Welcome splash: Coach Bara stands by a closed door and says hello. Open it and the story runs (about 8 seconds):
//  1. the door swings open, Bara steps into the light and the view dives through the doorway (~1.8s)
//  2. space: a first-person flight through the stars, with "Entering the realm of unlimited possibilities" in white (~4.2s)
//  3. the stars fade, Bara rockets down onto the landing page, touches down, turns round to face us, waves, and the splash closes
//  - Shows once per browser session (sessionStorage). Returning in the same session goes straight to the site.
//  - The door, the "click here" hint, the speech bubble, "Skip" and the Escape key all start it; Skip or Escape during it jumps to the site.
//  - Reduce motion: no animation; clicking enters immediately.
//  - Accessible: it's a modal dialog, focus starts on the dialog (Tab reaches the door), focus stays inside the splash,
//    and the site behind it is made inert until it closes.
import { useCallback, useEffect, useRef, useState } from 'react'
import Bara from './mascot/Bara'
import BaraPose from './mascot/BaraPose'
import SpaceWarp from './SpaceWarp'
import '../styles/splash.css'

const SEEN_KEY = 'cc-splash-seen'
const LINES = ['Hi, I’m your new coach, Coach Bara.', 'Open the door to your future.']
const QUOTE = 'Entering the realm of unlimited possibilities'
// the story's clock (ms after the click)
const T_SPACE = 1750, T_FALL = T_SPACE + 4200, T_LAND = T_FALL + 1700, T_TURN = T_LAND + 650, T_FRONT = T_TURN + 320, T_DONE = T_FRONT + 1900
type Phase = 'idle' | 'door' | 'space' | 'fall' | 'landed'
const GAP_MS = 1000 // pause between the two speech bubbles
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
  const [phase, setPhase] = useState<Phase>('idle')
  const [face, setFace] = useState<'back' | 'turn' | 'front'>('back') // after landing: Bara turns round to face us
  const leaving = phase !== 'idle'
  const timers = useRef<number[]>([])
  const [typed, setTyped] = useState(0)
  const [walk, setWalk] = useState(0)
  const doorRef = useRef<HTMLButtonElement>(null)
  const baraRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [line, setLine] = useState(0)
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const chars = Array.from(LINES[line]) // emoji-safe

  // Typewriter for the speech bubble: line 1, a one-second pause, then line 2 in a fresh bubble.
  useEffect(() => {
    if (reducedMotion()) { setLine(LINES.length - 1); setTyped(Array.from(LINES[LINES.length - 1]).length); return }
    setTyped(0)
    let i = 0
    let timer = 0
    let next = 0
    const start = window.setTimeout(() => {
      timer = window.setInterval(() => {
        i += 1
        setTyped(i)
        if (i >= chars.length) {
          clearInterval(timer)
          if (line < LINES.length - 1) next = window.setTimeout(() => setLine(line + 1), GAP_MS)
        }
      }, 26)
    }, line === 0 ? 900 : 250)
    return () => { clearTimeout(start); clearInterval(timer); clearTimeout(next) }
  }, [line, chars.length])

  // Start the story; once it is running, calling this again (Skip, Escape) jumps straight to the site.
  const enter = useCallback(() => {
    try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* ignore */ }
    if (leaving || reducedMotion()) { timers.current.forEach(clearTimeout); onDone(); return }
    // Capy walks from where he stands to the door, then the view zooms into the doorway.
    const d = doorRef.current?.getBoundingClientRect()
    const b = baraRef.current?.getBoundingClientRect()
    const st = stageRef.current?.getBoundingClientRect()
    if (d && b) setWalk(d.left + d.width / 2 - (b.left + b.width / 2))
    if (d && st) setZoom({ x: d.left + d.width / 2 - st.left, y: d.top + d.height * 0.62 - st.top })
    setPhase('door')
    timers.current = [
      window.setTimeout(() => setPhase('space'), T_SPACE),
      window.setTimeout(() => setPhase('fall'), T_FALL),
      window.setTimeout(() => setPhase('landed'), T_LAND),
      window.setTimeout(() => setFace('turn'), T_TURN),
      window.setTimeout(() => setFace('front'), T_FRONT),
      window.setTimeout(onDone, T_DONE),
    ]
  }, [leaving, onDone])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  // Focus the main button, lock page scroll, Escape = skip, keep Tab inside the splash.
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true }) // on the dialog itself (no ring); Tab then reaches the door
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
    <div ref={rootRef} tabIndex={-1} className={`splash ${leaving ? 'is-leaving' : ''} phase-${phase}`} role="dialog" aria-modal="true" aria-labelledby="splash-title">
      {/* soft drifting orange and mint circles (decorative) */}
      <div className="splash-particles" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => <span key={i} className={`p p${i + 1}`} />)}
      </div>

      <button type="button" className="splash-skip" onClick={() => enter()}>Skip</button>

      <div ref={stageRef} className={`splash-stage${leaving ? ' is-zooming' : ''}`} style={zoom ? { ['--zx' as string]: `${zoom.x}px`, ['--zy' as string]: `${zoom.y}px` } : undefined}>
        <h1 id="splash-title" className="sr-only">Welcome to Career Coach</h1>

        <div className="splash-hero">
          <button type="button" className="splash-bubble" onClick={() => enter()} aria-label={LINES[line]} key={line}>
            <span aria-hidden="true">
              <span>{chars.slice(0, typed).join('')}</span>
              <span className="ghost">{chars.slice(typed).join('')}</span>
            </span>
          </button>

          <div className="door-scene">
            <div className="bara-rise" ref={baraRef}>
              <div className="bara-walk" style={{ ['--walk' as string]: `${walk}px` }}>
                <div className="bara-idle">
                  <Bara rocket happy={leaving} />
                </div>
              </div>
              <div className="bara-shadow" aria-hidden="true" />
            </div>

            <div className="door-wrap"><button ref={doorRef} type="button" className="door" onClick={() => enter()} aria-label="Open the door">
              <span className="door-glow" aria-hidden="true"><i /><i /><i /></span>
              <span className="door-leaf" aria-hidden="true">
                <span className="door-panel" /><span className="door-panel" /><span className="door-knob" />
              </span>
            </button>
            <span className={`door-hint${line === LINES.length - 1 && typed >= chars.length ? ' on' : ''}`} aria-hidden="true" onClick={() => enter()}>
              <svg viewBox="0 0 70 54" width="62" height="48" focusable="false"><path d="M38 50C14 44 12 22 30 8" /><path d="M22 7l9-2 3 11" /></svg>
              <span>click here!</span>
            </span>
            </div>
          </div>
        </div>

      </div>

      {/* space: a first-person flight, with the line in white */}
      {(phase === 'space' || phase === 'fall' || phase === 'landed') && (
        <div className="space" aria-hidden={phase !== 'space'}>
          {phase === 'space' && <SpaceWarp />}
          <div className="space-glow" aria-hidden="true"><i /><i /><i /></div>
          {/* Bara flies on ahead of us, seen from behind, getting smaller as he races into the distance */}
          {phase === 'space' && <div className="space-bara"><div className="space-bara-fly"><BaraPose pose="back" size="100%" motion="none" noOranges /></div><span className="space-bara-trail" /></div>}
          <div className="space-vignette" aria-hidden="true" />
          <p className="space-quote">{QUOTE}</p>
        </div>
      )}

      {/* then Capy falls onto the landing page */}
      {(phase === 'fall' || phase === 'landed') && (
        <div className={`capy-fall${phase === 'landed' ? ' landed' : ''}`} aria-hidden="true">
          <div className="capy-fall-body">
            <div className={`capy-spin face-${face}`}>
              <BaraPose pose={face === 'front' ? 'hello' : 'back'} size="100%" motion="none" noOranges />
            </div>
          </div>
          <span className="capy-shadow" /><span className="capy-ring" />
        </div>
      )}
    </div>
  )
}
