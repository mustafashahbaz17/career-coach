// Smooth, eased scrolling (Lenis) for the marketing pages only. Loaded on demand,
// desktop mouse/trackpad only (phones already scroll smoothly), and off when the
// device asks for reduced motion. Removed again when the page unmounts.
import { useEffect } from 'react'

export function useSmoothScroll() {
  useEffect(() => {
    const ok = window.matchMedia('(hover: hover) and (pointer: fine)').matches
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!ok) return
    let lenis: { destroy(): void } | null = null
    let live = true
    void Promise.all([import('lenis'), import('lenis/dist/lenis.css')]).then(([m]) => {
      if (!live) return
      lenis = new m.default({ autoRaf: true, lerp: 0.09, anchors: true })
    }).catch(() => { /* plain scrolling is fine */ })
    return () => { live = false; lenis?.destroy() }
  }, [])
}
