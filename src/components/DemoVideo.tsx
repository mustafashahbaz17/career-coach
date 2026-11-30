// A short, silent screen recording of the real app, in a browser-window frame, with a caption.
// Used on the landing page and the walkthrough. The clips live in public/media/<name>.mp4 (+ .jpg poster)
// and were recorded with a SAMPLE student (see docs/PAGES.md › Walkthrough clips); every caption says so.
//  - Plays only while it's on screen (and pauses when scrolled away), muted and looping.
//  - Respects "reduce motion": no autoplay; the poster shows with a Play button, and the browser's controls.
//  - Loads nothing until it's near the screen (preload="none").
import { useEffect, useRef, useState } from 'react'

export type DemoClip = 'hero' | 'signup' | 'profile' | 'quiz' | 'matches' | 'tracker' | 'cv' | 'coach' | 'interview' | 'negotiate' | 'vent' | 'plans'

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function DemoVideo({ clip, title, caption, address, priority }: {
  clip: DemoClip
  title: string // what the clip shows, for screen readers
  caption: string
  address: string // shown in the fake address bar, e.g. "careercoach-pk.vercel.app/matches"
  priority?: boolean // the hero: start loading straight away
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [still] = useState(reduceMotion)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const v = ref.current
    if (!v || still) return
    if (typeof IntersectionObserver === 'undefined') { void v.play().catch(() => {}); return }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => {})
      else v.pause()
    }, { threshold: 0.35 })
    io.observe(v)
    return () => io.disconnect()
  }, [still])

  return (
    <figure className="demo">
      <div className="demo-frame">
        <div className="demo-bar" aria-hidden="true">
          <span className="dots"><i /><i /><i /></span>
          <span className="addr">{address}</span>
        </div>
        <div className="demo-screen">
          <video
            ref={ref}
            src={`/media/${clip}.mp4`}
            poster={`/media/${clip}.jpg`}
            muted
            loop
            playsInline
            preload={priority ? 'auto' : 'none'}
            controls={still}
            aria-label={`${title} (silent screen recording)`}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
          {still && !playing && (
            <button type="button" className="demo-play" onClick={() => void ref.current?.play()} aria-label={`Play: ${title}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
            </button>
          )}
        </div>
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  )
}
