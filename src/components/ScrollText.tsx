// A paragraph whose words fill in from soft to full as you scroll it into the middle of the screen, like reading along.
// The text is all there for screen readers and for "reduce motion" (everything full from the start). No libraries.
import { useEffect, useMemo, useRef, useState } from 'react'

export default function ScrollText({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text])
  const [lit, setLit] = useState(() => (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? words.length : 0))

  useEffect(() => {
    if (lit >= words.length && typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const update = () => {
      raf = 0
      const el = ref.current; if (!el) return
      const r = el.getBoundingClientRect()
      // 0 when the paragraph's top reaches 85% down the screen, 1 when its bottom reaches 45%
      const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.4)))
      setLit(Math.round(p * words.length))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll)
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [words.length]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <p ref={ref} className={`scroll-text${className ? ' ' + className : ''}`}>
      {words.map((w, i) => <span key={i} className={i < lit ? 'on' : ''}>{w}{' '}</span>)}
    </p>
  )
}
