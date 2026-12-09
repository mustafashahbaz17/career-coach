// Coach Capy as the interviewer for "Practise by voice": our own capybara in a charcoal suit and an orange tie,
// sitting at a desk with his clipboard. Pure SVG + CSS (no video), so it is light and works on phones.
//   speaking  – his mouth opens and closes with the voice agent's audio level, small head bob
//   listening – the call is live and he is quiet: slow nod, blinks every few seconds
//   idle      – between questions or in Type mode: still, clipboard up
// The mouth only moves while `state` is speaking, and it follows the AGENT's audio (getAudioBands),
// so the student's microphone can never move it. Bobbing and nodding are off with reduced motion
// (see .bi rules in polish.css). The head shapes are the same as the mascot sheet's Coach Capy.
import { useEffect, useRef } from 'react'

export type InterviewerState = 'speaking' | 'listening' | 'idle'

const LABELS: Record<InterviewerState, string> = {
  speaking: 'Coach Capy, your interviewer, is asking the question',
  listening: 'Coach Capy is listening to your answer',
  idle: 'Coach Capy, your interviewer, at his desk',
}

export default function BaraInterviewer({ state, level, size = 200 }: { state: InterviewerState; level?: () => number; size?: number }) {
  const mouth = useRef<SVGEllipseElement>(null)
  const smile = useRef<SVGPathElement>(null)

  useEffect(() => {
    const m = mouth.current, s = smile.current
    if (!m || !s) return
    if (state !== 'speaking' || !level) { m.setAttribute('ry', '0'); s.style.opacity = '1'; return }
    let raf = 0, shown = 0
    const tick = () => {
      // ease toward the new level so the mouth doesn't flicker
      shown += (Math.min(1, level() * 1.6) - shown) * 0.45
      m.setAttribute('ry', (shown * 9).toFixed(2))
      s.style.opacity = shown > 0.08 ? '0' : '1'
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); m.setAttribute('ry', '0'); s.style.opacity = '1' }
  }, [state, level])

  return (
    <svg className={`bi bi-${state}`} viewBox="0 0 240 250" width={size} role="img" aria-label={LABELS[state]}>
      <title>{LABELS[state]}</title>
      {/* body in a suit */}
      <ellipse cx="120" cy="196" rx="74" ry="56" fill="#B57E4B" />
      <path d="M50 192 q0 -40 42 -50 l28 44 l28 -44 q42 10 42 50 v40 h-140z" fill="#33383D" />
      <path d="M92 142 l28 44 l28 -44 q-28 -6 -56 0z" fill="#F7F4EE" />
      <path d="M92 142 l12 52 l16 -8 z M148 142 l-12 52 l-16 -8 z" fill="#25292D" />
      <path d="M114 150 h12 l-2 8 h-8z" fill="#E0721B" />
      <path d="M116 158 h8 l5 26 l-9 9 l-9 -9z" fill="#FF8C2F" />
      <circle cx="104" cy="204" r="2.2" fill="#1C1F22" /><circle cx="104" cy="216" r="2.2" fill="#1C1F22" />
      <path d="M150 170 h14" stroke="#F7F4EE" strokeWidth="3" strokeLinecap="round" />
      {/* desk */}
      <rect x="4" y="214" width="232" height="36" rx="4" fill="#7A4E2D" />
      <rect x="4" y="214" width="232" height="6" rx="3" fill="#94623A" />
      {/* left paw resting on the desk */}
      <path d="M70 184 L58 214" stroke="#33383D" strokeWidth="20" strokeLinecap="round" />
      <ellipse cx="58" cy="216" rx="12" ry="8" fill="#94623A" />
      {/* right paw with the clipboard */}
      <g className="bi-clip">
        <path d="M170 184 L184 206" stroke="#33383D" strokeWidth="20" strokeLinecap="round" />
        <g transform="translate(170 178) rotate(-8)">
          <rect x="0" y="0" width="40" height="40" rx="4" fill="#fff" stroke="#DCD6C8" />
          <rect x="13" y="-4" width="14" height="8" rx="2" fill="#94623A" />
          <rect x="6" y="12" width="26" height="3" rx="1.5" fill="#B9B3A6" />
          <rect x="6" y="20" width="20" height="3" rx="1.5" fill="#B9B3A6" />
          <rect x="6" y="28" width="23" height="3" rx="1.5" fill="#B9B3A6" />
        </g>
        <ellipse cx="186" cy="208" rx="11" ry="8" fill="#94623A" />
      </g>
      {/* head */}
      <g className="bi-head">
        <ellipse cx="70" cy="58" rx="9" ry="8" fill="#94623A" /><ellipse cx="170" cy="58" rx="9" ry="8" fill="#94623A" />
        <ellipse cx="70" cy="59" rx="4" ry="3.4" fill="#6E4527" /><ellipse cx="170" cy="59" rx="4" ry="3.4" fill="#6E4527" />
        <path d="M58 96 q0 -40 34 -40 h56 q34 0 34 40 v26 q0 44 -62 44 q-62 0 -62 -44z" fill="#B57E4B" />
        <path d="M70 70 q6 -12 24 -12 h52 q18 0 24 12" stroke="#C99560" strokeWidth="7" fill="none" strokeLinecap="round" opacity=".55" />
        <path d="M74 112 q0 -18 22 -18 h48 q22 0 22 18 v18 q0 30 -46 30 q-46 0 -46 -30z" fill="#94623A" />
        <path d="M100 106 h40 q8 0 6 7 q-4 10 -26 10 q-22 0 -26 -10 q-2 -7 6 -7z" fill="#4A2F1C" />
        <path d="M106 110 q4 3 8 1 M126 111 q4 2 8 -1" stroke="#1E130B" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d="M120 123 v8" stroke="#2E1F14" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path ref={smile} d="M110 136 q10 7 20 0" stroke="#2E1F14" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <ellipse ref={mouth} className="bi-mouth" cx="120" cy="138" rx="9" ry="0" fill="#3A2414" />
        <g className="bi-eyes">
          <g fill="#2E1F14"><ellipse cx="88" cy="84" rx="5" ry="5.5" /><ellipse cx="152" cy="84" rx="5" ry="5.5" /></g>
          <g fill="#fff"><circle cx="89.6" cy="82.2" r="1.5" /><circle cx="153.6" cy="82.2" r="1.5" /></g>
        </g>
        <path d="M80 79 q8 -5 16 0 M144 79 q8 -5 16 0" stroke="#6E4527" strokeWidth="4" fill="none" strokeLinecap="round" />
        <ellipse cx="74" cy="104" rx="7" ry="4" fill="#FF9A6B" opacity=".42" /><ellipse cx="166" cy="104" rx="7" ry="4" fill="#FF9A6B" opacity=".42" />
      </g>
    </svg>
  )
}
