// A short burst of confetti for real wins (finishing the quiz, saving a CV, an offer). Plain DOM pieces that fall and fade,
// then remove themselves. Does nothing when the visitor has reduced motion on. Never used in the Vent space.
const COLOURS = ['#FF8C2F', '#FFB266', '#3A4534', '#8FB08A', '#F1EBDF', '#E86A33']

export function confetti(from?: Element | null, count = 46) {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = from?.getBoundingClientRect()
  const ox = r ? r.left + r.width / 2 : window.innerWidth / 2
  const oy = r ? r.top + r.height / 2 : window.innerHeight * 0.35
  const layer = document.createElement('div')
  layer.className = 'confetti-layer'
  layer.setAttribute('aria-hidden', 'true')
  for (let i = 0; i < count; i++) {
    const b = document.createElement('i')
    const angle = (Math.random() * 140 - 160) * (Math.PI / 180) // mostly upward, fanning out
    const power = 160 + Math.random() * 260
    b.className = 'confetti-bit'
    b.style.cssText = [
      `left:${ox}px`, `top:${oy}px`, `background:${COLOURS[i % COLOURS.length]}`,
      `--dx:${Math.cos(angle) * power}px`, `--dy:${Math.sin(angle) * power}px`,
      `--rot:${Math.round(Math.random() * 720 - 360)}deg`, `--fall:${window.innerHeight * 0.55 + Math.random() * 220}px`,
      `width:${6 + Math.random() * 5}px`, `height:${9 + Math.random() * 6}px`, `animation-delay:${Math.random() * 120}ms`,
    ].join(';')
    layer.appendChild(b)
  }
  document.body.appendChild(layer)
  window.setTimeout(() => layer.remove(), 2400)
}
