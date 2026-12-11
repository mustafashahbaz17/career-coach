// One requestAnimationFrame loop for the whole page. It reads scrollY, works out the walk progress p
// and hands it to every module. It does nothing when scrollY hasn't changed (unless a module asked to keep
// going with wake(), e.g. while the walk cycle eases to a stop), and it stops when the tab is hidden.
import { clamp } from './world'

export type Frame = { p: number; scrollY: number; dy: number; now: number; dt: number }
type Listener = (f: Frame) => void

export function createScroll(walk: HTMLElement) {
  const listeners: Listener[] = []
  let top = 0
  let travel = 1
  let lastY = -1
  let lastT = 0
  let raf = 0
  let dirty = true
  let wakeUntil = 0

  const measure = () => {
    top = walk.getBoundingClientRect().top + window.scrollY
    travel = Math.max(1, walk.offsetHeight - window.innerHeight)
    dirty = true
  }

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick)
    const y = window.scrollY
    if (y === lastY && !dirty && now > wakeUntil) { lastT = now; return }
    const dt = Math.min(0.05, Math.max(0.001, (now - (lastT || now)) / 1000))
    const dy = lastY < 0 ? 0 : y - lastY
    lastY = y
    lastT = now
    dirty = false
    const frame: Frame = { p: clamp((y - top) / travel, 0, 1), scrollY: y, dy, now, dt }
    for (const l of listeners) l(frame)
  }

  const start = () => { if (!raf) { lastT = 0; raf = requestAnimationFrame(tick) } }
  const stop = () => { cancelAnimationFrame(raf); raf = 0 }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()))
  window.addEventListener('resize', measure)
  measure()
  start()

  return {
    on: (l: Listener) => listeners.push(l),
    remeasure: measure,
    /** keep frames coming for another ~100 ms even if the scroll position doesn't change */
    wake: () => { wakeUntil = performance.now() + 100 },
    yForP: (p: number) => top + p * travel,
  }
}
