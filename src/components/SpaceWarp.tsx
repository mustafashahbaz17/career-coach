// A first-person flight through space, drawn on a canvas: stars stream out from the middle of the screen and the speed builds
// from a slow drift to a rush. The caller mounts it only while the space scene is on screen, so it stops (and frees its
// animation frame) as soon as it is removed. Decorative only: hidden from screen readers, and never shown for "reduce motion".
import { useEffect, useRef } from 'react'

type Star = { x: number; y: number; z: number; tint: number }
const TINTS = ['255,255,255', '255,255,255', '255,255,255', '190,215,255', '255,222,178', '255,170,100']

export default function SpaceWarp({ rampMs = 3000 }: { rampMs?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0, h = 0
    const fit = () => {
      w = canvas.clientWidth; h = canvas.clientHeight
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()
    addEventListener('resize', fit)

    const N = 520
    const stars: Star[] = Array.from({ length: N }, () => ({ x: (Math.random() * 2 - 1), y: (Math.random() * 2 - 1), z: Math.random() * 0.98 + 0.02, tint: Math.floor(Math.random() * TINTS.length) }))
    const start = performance.now()
    let last = start, raf = 0

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const t = now - start
      const k = Math.min(1, t / rampMs)
      const speed = 0.045 + 1.55 * k * k // slow drift at first, then a rush
      const cx = w / 2, cy = h / 2, f = Math.max(w, h) * 0.62
      // a soft trail: paint the old frame back mostly dark instead of clearing, so fast stars leave streaks
      ctx.fillStyle = `rgba(4,5,16,${0.55 - 0.3 * k})`
      ctx.fillRect(0, 0, w, h)
      for (const s of stars) {
        const pz = s.z
        s.z -= speed * dt
        if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; s.tint = Math.floor(Math.random() * TINTS.length); continue }
        const px = cx + (s.x / pz) * f * 0.5, py = cy + (s.y / pz) * f * 0.5
        const x = cx + (s.x / s.z) * f * 0.5, y = cy + (s.y / s.z) * f * 0.5
        if (x < -40 || x > w + 40 || y < -40 || y > h + 40) { s.z = 0.021; continue }
        const near = 1 - s.z
        ctx.strokeStyle = `rgba(${TINTS[s.tint]},${Math.min(1, 0.25 + near * 0.9)})`
        ctx.lineWidth = 0.6 + near * 2.4
        ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke()
      }
      raf = requestAnimationFrame(frame)
    }
    ctx.fillStyle = '#04050f'; ctx.fillRect(0, 0, w, h)
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit) }
  }, [rampMs])

  return <canvas ref={ref} className="space-canvas" aria-hidden="true" />
}
