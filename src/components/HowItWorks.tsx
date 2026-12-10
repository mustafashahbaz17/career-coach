// "How it works" as a scroll story. On a wide screen the screen recording stays pinned on the left while the three steps scroll past
// on the right; whichever step is in the middle of the screen is the active one, its clip plays, and a line fills as you go down.
// On a phone it falls back to the plain list with each step's clip under its text (DemoVideo). With "reduce motion" the pinned clip
// swaps instantly and shows its still picture instead of playing. Without JavaScript all three steps just read as a list.
// Clips: public/media/<name>.mp4 (+ .jpg), recorded with a sample student.
import { useEffect, useRef, useState } from 'react'
import DemoVideo, { type DemoClip } from './DemoVideo'

export type Step = { title: string; text: string; clip: DemoClip; address: string; label: string }
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function HowItWorks({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0)
  const [still] = useState(reduced)
  const stageRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const videos = useRef<(HTMLVideoElement | null)[]>([])

  // Which step is in the middle band of the screen
  useEffect(() => {
    const items = listRef.current?.querySelectorAll<HTMLElement>('[data-step]')
    if (!items || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step))
    }, { rootMargin: '-45% 0px -45% 0px' })
    items.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  // Only the active clip plays, from the start, and only while the pinned stage is visible on a wide screen
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return
      if (i === active && !still && matchMedia('(min-width: 901px)').matches) { v.currentTime = 0; void v.play().catch(() => undefined) } else v.pause()
    })
  }, [active, still])

  // The progress line: 0 at the top of the list, 1 at the bottom
  useEffect(() => {
    const el = listRef.current
    if (!el || still) return
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const p = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / r.height))
      el.style.setProperty('--story-p', p.toFixed(3))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll)
    return () => { removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [still])

  const cur = steps[active] ?? steps[0]
  return (
    <div className="story">
      <div className="story-stage" ref={stageRef} aria-hidden="true">
        <figure className="demo">
          <div className="demo-frame">
            <div className="demo-bar"><span className="dots"><i /><i /><i /></span><span className="addr">{cur.address}</span></div>
            <div className="demo-screen">
              {steps.map((s, i) => (
                <video key={s.clip} ref={(el) => { videos.current[i] = el }} className={`story-vid${i === active ? ' on' : ''}`}
                  src={still ? undefined : `/media/${s.clip}.mp4`} poster={`/media/${s.clip}.jpg`} muted loop playsInline preload="none" tabIndex={-1} />
              ))}
            </div>
          </div>
          <figcaption>Sample student and organisations. {cur.label}</figcaption>
        </figure>
      </div>

      <ol className="story-steps" ref={listRef}>
        {steps.map((s, i) => (
          <li key={s.title} data-step={i} className={`story-step${i === active ? ' on' : ''}${i < active ? ' done' : ''}`}>
            <span className="ed-n" aria-hidden="true">{i + 1}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            {/* phones: this step's own clip, shown under its text (the pinned stage is hidden there) */}
            <div className="story-inline"><DemoVideo clip={s.clip} title={s.label} caption="Sample student and organisations." address={s.address} /></div>
          </li>
        ))}
      </ol>
    </div>
  )
}
