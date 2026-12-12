// A 3D carousel of the tools: browser windows arranged on a ring that turns to the one you pick. The front one plays its screen
// recording; the others show a still. Turn it with the arrow buttons, the chips, the left and right arrow keys, a swipe or a drag,
// or click a card at the side. Nothing moves by itself. With "reduce motion" it turns instantly and shows stills only.
// Clips: public/media/<name>.mp4 (+ .jpg), recorded with a sample student. Only the front card is reachable by keyboard and screen readers.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DemoClip } from './DemoVideo'

export type Tool = { clip: DemoClip; title: string; text: string; premium?: boolean; address: string; detail?: ReactNode; heading?: string }
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function ToolCarousel({ tools, start = 0, large = false }: { tools: Tool[]; start?: number; large?: boolean }) {
  const N = tools.length
  const [n, setN] = useState(start) // unbounded turn count, so going past the last card keeps turning the same way
  const [still] = useState(reduced)
  const [visible, setVisible] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const videos = useRef<(HTMLVideoElement | null)[]>([])
  const drag = useRef<{ x: number; moved: boolean } | null>(null)
  const justDragged = useRef(false) // the click that follows a drag must not pick a card
  const active = ((n % N) + N) % N

  function go(i: number) { // shortest way round to card i
    const d = ((i - active) % N + N) % N
    setN(n + (d > N / 2 ? d - N : d))
  }

  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return
      if (i === active && visible && !still) { v.currentTime = 0; void v.play().catch(() => undefined) } else v.pause()
    })
  }, [active, visible, still])

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight') { e.preventDefault(); setN(n + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setN(n - 1) }
  }
  function down(e: React.PointerEvent) { drag.current = { x: e.clientX, moved: false } }
  function move(e: React.PointerEvent) { const d = drag.current; if (d && Math.abs(e.clientX - d.x) > 8) d.moved = true }
  function up(e: React.PointerEvent) {
    const d = drag.current; drag.current = null
    if (d && d.moved) { justDragged.current = true; window.setTimeout(() => { justDragged.current = false }, 0) }
    if (d && Math.abs(e.clientX - d.x) > 50) setN(n + (e.clientX < d.x ? 1 : -1))
  }

  const hasCap = tools.some((t) => t.text || t.detail)
  return (
    <div className={`c3d${large ? ' c3d-lg' : ''}`} role="region" aria-roledescription="carousel" aria-label="The tools, as screen recordings" onKeyDown={onKey}>
      <div className="c3d-stage" ref={stageRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
        <div className="c3d-ring" style={{ ['--a' as string]: (n * 360) / N, ['--n' as string]: N, ['--step' as string]: 360 / N, ['--k' as string]: (1 / (2 * Math.tan(Math.PI / N))).toFixed(4) }}>
          {tools.map((s, i) => (
            <div key={s.clip} className={`c3d-card${i === active ? ' on' : ''}`} style={{ ['--i' as string]: i }}
              aria-hidden={i === active ? undefined : true}
              onClick={() => { if (i !== active && !justDragged.current) go(i) }}>
              <div className="demo-frame">
                <div className="demo-bar" aria-hidden="true"><span className="dots"><i /><i /><i /></span><span className="addr">{s.address}</span></div>
                <div className="demo-screen">
                  <video ref={(el) => { videos.current[i] = el }} src={still ? undefined : `/media/${s.clip}.mp4`} poster={`/media/${s.clip}.jpg`}
                    muted loop playsInline preload="none" tabIndex={-1} aria-label={`${s.title} (silent screen recording)`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={`c3d-controls${hasCap ? '' : ' c3d-bare'}`}>
        <button type="button" className="c3d-arrow" onClick={() => setN(n - 1)} aria-label="Previous tool">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        {hasCap && (
          /* every description sits in the same grid cell, so the box is as tall as the longest and nothing jumps when you turn the ring */
          <div className="c3d-caption" aria-live="polite">
            {tools.map((s, i) => (
              <div key={s.clip} className={`c3d-text${i === active ? ' on' : ''}`} aria-hidden={i === active ? undefined : true}>
                <h3>{s.heading ?? s.title}{s.premium && <span className="ed-prem">Premium</span>}</h3>
                {s.text && <p>{s.text}</p>}
                {s.detail}
                {!s.detail && <p className="small muted">Sample student and organisations; the AI suggestions shown are examples.</p>}
              </div>
            ))}
          </div>
        )}
        <button type="button" className="c3d-arrow" onClick={() => setN(n + 1)} aria-label="Next tool">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
      <div className="c3d-chips" role="group" aria-label="Choose a tool">
        {tools.map((s, i) => (
          <button key={s.clip} type="button" className={`c3d-chip${i === active ? ' on' : ''}`} aria-pressed={i === active} onClick={() => go(i)}>{s.title}</button>
        ))}
      </div>
    </div>
  )
}
