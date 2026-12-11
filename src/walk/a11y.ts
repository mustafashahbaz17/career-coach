// Accessibility and "be kind to the device" helpers:
//  - tracks prefers-reduced-motion (no walk cycle, no loops; the world still pans and reveals fade)
//  - pauses CSS loops when the stage is off-screen (IntersectionObserver)
export function initA11y(opts: { stage: HTMLElement; wake: () => void }) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  const apply = () => { document.documentElement.dataset.motion = mq.matches ? 'reduce' : 'full'; opts.wake() }
  mq.addEventListener('change', apply)
  apply()
  const io = new IntersectionObserver(([e]) => opts.stage.classList.toggle('paused', !e.isIntersecting), { threshold: 0 })
  io.observe(opts.stage)
  return { reduced: () => mq.matches }
}
