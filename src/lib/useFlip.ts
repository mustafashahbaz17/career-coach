// Smooth "glide" when cards change place (GSAP Flip). The library is loaded on
// demand so it stays out of the main bundle, and nothing animates for people
// who ask their device to reduce motion.
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

type FlipMod = { gsap: typeof import('gsap').gsap; Flip: typeof import('gsap/Flip').Flip }

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Mark each item with data-flip-id. Call `capture()` right before the state
 *  change that moves items, and pass the changing data as `dep`. */
export function useFlip(dep: unknown) {
  const mod = useRef<FlipMod | null>(null)
  const state = useRef<ReturnType<FlipMod['Flip']['getState']> | null>(null)

  useEffect(() => {
    if (reduced()) return
    let live = true
    void Promise.all([import('gsap'), import('gsap/Flip')]).then(([g, f]) => {
      if (!live) return
      g.gsap.registerPlugin(f.Flip)
      mod.current = { gsap: g.gsap, Flip: f.Flip }
    }).catch(() => { /* no animation is fine */ })
    return () => { live = false }
  }, [])

  const capture = useCallback(() => {
    if (!mod.current || reduced()) return
    state.current = mod.current.Flip.getState('[data-flip-id]')
  }, [])

  useLayoutEffect(() => {
    const s = state.current
    const m = mod.current
    if (!s || !m) return
    state.current = null
    // A CSS transition on transform would fight GSAP, so switch it off while the cards glide.
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-flip-id]'))
    els.forEach((el) => { el.style.transition = 'none' })
    m.Flip.from(s, {
      targets: els, duration: 0.85, ease: 'power3.inOut', nested: false,
      // Cards that actually travel lift off the board (shadow + on top) while they move.
      onStart: () => els.forEach((el) => { if (el.style.transform && Math.abs(new DOMMatrix(el.style.transform).m41) > 40) el.classList.add('flip-lift') }),
      onComplete: () => els.forEach((el) => { el.style.transition = ''; el.classList.remove('flip-lift') }),
    })
  }, [dep])

  return capture
}
