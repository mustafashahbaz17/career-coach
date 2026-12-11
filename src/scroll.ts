// One requestAnimationFrame loop for the whole page. It reads scrollY, works out the walk progress p
// and hands it to every module. It does nothing when scrollY hasn't changed, and stops when the tab is hidden.
import { clamp } from './world'

export type Frame = { p: number; scrollY: number }
type Listener = (f: Frame) => void

export function createScroll(walk: HTMLElement) {
  const listeners: Listener[] = []
  let top = 0
  let travel = 1
  let lastY = -1
  let raf = 0
  let dirty = true

  const measure = () => {
    top = walk.getBoundingClientRect().top + window.scrollY
    travel = Math.max(1, walk.offsetHeight - window.innerHeight)
    dirty = true
  }

  const tick = () => {
    raf = requestAnimationFrame(tick)
    const y = window.scrollY
    if (y === lastY && !dirty) return
    lastY = y
    dirty = false
    const frame: Frame = { p: clamp((y - top) / travel, 0, 1), scrollY: y }
    for (const l of listeners) l(frame)
  }

  const start = () => { if (!raf) raf = requestAnimationFrame(tick) }
  const stop = () => { cancelAnimationFrame(raf); raf = 0 }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()))
  window.addEventListener('resize', measure)
  measure()
  start()

  return {
    on: (l: Listener) => listeners.push(l),
    remeasure: measure,
    /** scrollY that puts the walk at progress p */
    yForP: (p: number) => top + p * travel,
  }
}
