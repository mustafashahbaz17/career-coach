// Tips as a small looping slideshow (Interview practice, CV studio, Coach, Negotiation): each tip has a short animation.
// Advances by itself every few seconds; stops while the mouse or keyboard focus is inside, when the student
// presses Pause, and always when the system asks for reduced motion (then the dots and arrows are the way through).
import { useEffect, useState } from 'react'

// Counts up to `to` once, when the slide appears (straight to the number if motion is reduced).
function Count({ to }: { to: number }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return }
    const start = performance.now() + 200
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / 1400))
      setN(Math.round(to * (1 - (1 - p) ** 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>+{n}</>
}

const EVERY_MS = 6500

type ArtKind = 'mic' | 'timer' | 'star' | 'numbers' | 'doc' | 'target' | 'tick' | 'shield' | 'chat' | 'figure' | 'offer' | 'lock'
export type Tip = { title: string; text: string; art: ArtKind; action?: { label: string; run: () => void } }

export const INTERVIEW_TIPS: Tip[] = [
  { art: 'mic', title: 'Pick a quiet spot', text: 'Find a quiet spot and allow the microphone when your browser asks.' },
  { art: 'timer', title: 'The clock waits for Coach Capy', text: 'The timer starts when Coach Capy finishes reading the question. Ask him to repeat it if you need to.' },
  { art: 'star', title: 'Answer in four steps', text: 'Use STAR: Situation, Task, Action, Result.' },
  { art: 'numbers', title: 'Name real numbers', text: 'Name real numbers and outcomes from your experience.' },
]

const G = '#3A4534', O = '#FF8C2F', P = '#F1EBDF', INK = '#1f2a22'

function Art({ kind }: { kind: ArtKind }) {
  if (kind === 'doc') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <rect x="70" y="10" width="80" height="102" rx="8" fill={P} stroke={G} strokeWidth="3" />
      <rect x="82" y="22" width="30" height="8" rx="4" fill={G} />
      {[44, 58, 72, 86].map((y, i) => <rect key={y} className="ts-line" style={{ animationDelay: `${0.3 + i * 0.3}s` }} x="82" y={y} width={i === 3 ? 34 : 56} height="6" rx="3" fill="#B9C2AB" />)}
      <g className="ts-chip"><rect x="140" y="84" width="68" height="24" rx="12" fill={O} /><text x="174" y="100" textAnchor="middle" fontSize="12" fontWeight="700" fill={INK}>Saved</text></g>
    </svg>
  )
  if (kind === 'target') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <circle cx="110" cy="60" r="44" fill="none" stroke="#B9C2AB" strokeWidth="3" />
      <circle cx="110" cy="60" r="28" fill="none" stroke="#B9C2AB" strokeWidth="3" />
      <circle className="ts-pop" style={{ animationDelay: '0.3s' }} cx="110" cy="60" r="12" fill={G} />
      <g className="ts-chip"><rect x="130" y="10" width="84" height="24" rx="12" fill={O} /><text x="172" y="26" textAnchor="middle" fontSize="12" fontWeight="700" fill={INK}>Analyst role</text></g>
    </svg>
  )
  if (kind === 'tick') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <g className="ts-pop" style={{ animationDelay: '0.3s' }}><circle cx="70" cy="60" r="30" fill={G} /><path d="M56 61l10 10 20-22" fill="none" stroke={P} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
      <g className="ts-pop" style={{ animationDelay: '0.9s' }}><circle cx="150" cy="60" r="30" fill={O} /><path d="M138 48l24 24M162 48l-24 24" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" /></g>
    </svg>
  )
  if (kind === 'shield') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <path className="ts-pop" style={{ animationDelay: '0.2s' }} d="M110 12l38 14v28c0 26-17 44-38 54-21-10-38-28-38-54V26z" fill={G} />
      <path className="ts-draw" d="M94 62l12 12 22-26" fill="none" stroke={P} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
  if (kind === 'chat') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <g className="ts-pop" style={{ animationDelay: '0.2s' }}><rect x="70" y="14" width="130" height="34" rx="14" fill={G} /><rect x="82" y="26" width="80" height="6" rx="3" fill={P} /><rect x="82" y="36" width="50" height="5" rx="2.5" fill="#9FAA90" /></g>
      <g className="ts-pop" style={{ animationDelay: '0.8s' }}><rect x="20" y="62" width="120" height="40" rx="14" fill="#fff" stroke={G} strokeWidth="2.5" /></g>
      <g className="ts-bounce" fill={O}><circle cx="62" cy="82" r="4" /><circle cx="78" cy="82" r="4" /><circle cx="94" cy="82" r="4" /></g>
    </svg>
  )
  if (kind === 'figure') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <g className="ts-pop" style={{ animationDelay: '0.2s' }}><rect x="30" y="30" width="160" height="56" rx="14" fill={G} /></g>
      <text className="ts-fade" style={{ animationDelay: '0.6s' }} x="110" y="66" textAnchor="middle" fontSize="21" fontWeight="800" fill={P}>PKR 100,000</text>
      <g className="ts-chip"><rect x="68" y="92" width="84" height="20" rx="10" fill={O} /><text x="110" y="106" textAnchor="middle" fontSize="11" fontWeight="700" fill={INK}>one number</text></g>
    </svg>
  )
  if (kind === 'offer') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <g className="ts-pop" style={{ animationDelay: '0.2s' }}><rect x="22" y="26" width="82" height="68" rx="12" fill={G} /><text x="63" y="66" textAnchor="middle" fontSize="13" fontWeight="700" fill={P}>Real offer</text></g>
      <g className="ts-pop" style={{ animationDelay: '0.7s' }}><rect x="116" y="26" width="82" height="68" rx="12" fill="none" stroke="#9FAA90" strokeWidth="2.5" strokeDasharray="6 5" /><text x="157" y="66" textAnchor="middle" fontSize="13" fontWeight="700" fill="#7b866f">Made up</text></g>
      <path className="ts-draw" d="M126 36l62 48M188 36l-62 48" fill="none" stroke={O} strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
  if (kind === 'lock') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <path className="ts-shackle" d="M90 54V42a20 20 0 0 1 40 0v12" fill="none" stroke={G} strokeWidth="7" strokeLinecap="round" />
      <rect x="76" y="54" width="68" height="50" rx="10" fill={G} />
      <circle cx="110" cy="76" r="6" fill={O} /><rect x="107" y="78" width="6" height="14" rx="3" fill={O} />
    </svg>
  )
  if (kind === 'mic') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <circle className="ts-ring ts-ring-a" cx="110" cy="58" r="30" />
      <circle className="ts-ring ts-ring-b" cx="110" cy="58" r="30" />
      <circle cx="110" cy="58" r="30" fill="#3A4534" />
      <rect x="102" y="40" width="16" height="26" rx="8" fill="#F1EBDF" />
      <path d="M96 58a14 14 0 0 0 28 0M110 72v8" fill="none" stroke="#F1EBDF" strokeWidth="3" strokeLinecap="round" />
      <g className="ts-chip"><rect x="146" y="14" width="68" height="24" rx="12" fill="#FF8C2F" /><text x="180" y="30" textAnchor="middle" fontSize="12" fontWeight="700" fill="#1f2a22">Allow mic</text></g>
    </svg>
  )
  if (kind === 'timer') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      <circle cx="110" cy="60" r="40" fill="none" stroke="#D3DAC8" strokeWidth="9" />
      <circle className="ts-timer" cx="110" cy="60" r="40" fill="none" stroke="#3A4534" strokeWidth="9" strokeLinecap="round" transform="rotate(-90 110 60)" />
      <text x="110" y="66" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1f2a22">2:00</text>
      <g className="ts-dots" fill="#FF8C2F"><circle cx="98" cy="86" r="4" /><circle cx="110" cy="86" r="4" /><circle cx="122" cy="86" r="4" /></g>
    </svg>
  )
  if (kind === 'star') return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      {['S', 'T', 'A', 'R'].map((l, i) => (
        <g key={l} className="ts-pop" style={{ animationDelay: `${0.25 + i * 0.35}s` }}>
          <rect x={20 + i * 46} y="40" width="40" height="40" rx="10" fill={i === 3 ? '#FF8C2F' : '#3A4534'} />
          <text x={40 + i * 46} y="68" textAnchor="middle" fontSize="22" fontWeight="800" fill={i === 3 ? '#1f2a22' : '#F1EBDF'}>{l}</text>
        </g>
      ))}
    </svg>
  )
  return (
    <svg viewBox="0 0 220 120" aria-hidden="true" focusable="false">
      {[34, 58, 82].map((h, i) => (
        <rect key={h} className="ts-bar" style={{ animationDelay: `${i * 0.2}s`, height: h, y: 100 - h }} x={30 + i * 30} width="22" rx="5" fill={i === 2 ? '#FF8C2F' : '#3A4534'} />
      ))}
      <text x="170" y="62" textAnchor="middle" fontSize="30" fontWeight="800" fill="#1f2a22"><Count to={120} /></text>
      <text className="ts-fade" x="170" y="82" textAnchor="middle" fontSize="12" fill="#4d5a50">people reached</text>
    </svg>
  )
}

export default function TipsSlideshow({ tips = INTERVIEW_TIPS, label = 'Interview tips' }: { tips?: Tip[]; label?: string }) {
  const TIPS = tips
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const [inside, setInside] = useState(false)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const playing = !paused && !inside && !reduced
  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setI((n) => (n + 1) % TIPS.length), EVERY_MS)
    return () => window.clearTimeout(t)
  }, [playing, i])

  const go = (n: number) => setI((n + TIPS.length) % TIPS.length)

  return (
    <section className="card flat tips-show hand" aria-roledescription="carousel" aria-label={label}
      onMouseEnter={() => setInside(true)} onMouseLeave={() => setInside(false)}
      onFocus={() => setInside(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setInside(false) }}>
      <div className="tips-head">
        <b>Tips</b>
        <span className="small muted" aria-hidden="true">{i + 1} of {TIPS.length}</span>
      </div>
      <div className="tips-stage">
        {TIPS.map((t, n) => (
          <div key={t.title} className={`tips-slide${n === i ? ' on' : ''}`} role="group" aria-roledescription="slide" aria-label={`Tip ${n + 1} of ${TIPS.length}`} inert={n !== i}>
            <div className="tips-art">{n === i && <Art kind={t.art} />}</div>
            <h4>{t.title}</h4>
            <p className="small">{t.text}</p>
            {t.action && <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={t.action.run}>{t.action.label}</button>}
          </div>
        ))}
      </div>
      <div className="tips-controls">
        <button type="button" className="tips-btn" onClick={() => go(i - 1)} aria-label="Previous tip">‹</button>
        <div className="tips-dots">
          {TIPS.map((t, n) => <button key={t.title} type="button" className={n === i ? 'on' : ''} aria-label={`Show tip ${n + 1}`} aria-current={n === i} onClick={() => go(n)} />)}
        </div>
        <button type="button" className="tips-btn" onClick={() => go(i + 1)} aria-label="Next tip">›</button>
        {!reduced && <button type="button" className="tips-btn tips-pp" onClick={() => setPaused((p) => !p)} aria-pressed={paused} aria-label={paused ? 'Play the tips' : 'Pause the tips'}>{paused ? '▶' : '❚❚'}</button>}
      </div>
      {playing && <i key={i} className="tips-progress" style={{ animationDuration: `${EVERY_MS}ms` }} aria-hidden="true" />}
    </section>
  )
}
