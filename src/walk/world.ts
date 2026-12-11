// The world: its size, the ground curve, and layer geometry. Everything that needs to know where the ground is
// (the drawn hill, the hero's feet, props) calls groundY(), so nothing can float.
export const WORLD = 11500 // world px at 1440 wide

export type Chapter = { id: string; label: string; start: number; end: number }
export const CHAPTERS: Chapter[] = [
  { id: 'hello', label: 'Hello', start: 0, end: 1300 },
  { id: 'check', label: 'Check', start: 1300, end: 3000 },
  { id: 'plan', label: 'Plan', start: 3000, end: 4800 },
  { id: 'tailor', label: 'Tailor', start: 4800, end: 6600 },
  { id: 'practise', label: 'Practise', start: 6600, end: 8500 },
  { id: 'plans', label: 'Plans', start: 8500, end: 10000 },
  { id: 'start', label: 'Start', start: 10000, end: 11500 },
]

/** Where the ground sits, as a fraction of the stage height (in world px: baseline = stageH * BASE). */
export const BASE = 0.8

export type Geometry = {
  vw: number // viewport width, px
  vh: number // viewport height, px
  scale: number // world scale: max(0.6, vw / 1440)
  vwWorld: number // viewport width in world px
  vhWorld: number // viewport height in world px
  baseline: number // ground baseline, world px from the top of the stage
  heroScreenX: number // hero's x on screen, px
  maxDist: number // the farthest the world can travel, world px
}

export function measure(): Geometry {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const scale = vw >= 1024 ? Math.max(0.7, vw / 1440) : vw >= 640 ? 0.8 : 0.6
  const vwWorld = vw / scale
  const vhWorld = vh / scale
  const heroFrac = vw >= 1024 ? 0.3 : vw >= 640 ? 0.25 : 0.18
  return { vw, vh, scale, vwWorld, vhWorld, baseline: vhWorld * BASE, heroScreenX: vw * heroFrac, maxDist: WORLD - vwWorld }
}

/** Ground height offset (world px, positive = down) = baseline + three summed sines. Same function draws and plants feet. */
export function groundY(x: number, baseline: number): number {
  const t = Math.PI * 2
  return baseline + 18 * Math.sin((x / 1400) * t) + 9 * Math.sin((x / 520) * t + 1.3) + 4 * Math.sin((x / 210) * t + 2.1)
}

/** Slope dy/dx of the ground at x. */
export function slopeAt(x: number, baseline: number): number {
  return (groundY(x + 4, baseline) - groundY(x - 4, baseline)) / 8
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** A hill silhouette's top edge. Shared by the drawn hills and by trees planted on them. */
export const hillY = (x: number, top: number, amp: number, wave: number, seed: number) =>
  top + amp * Math.sin(x / wave + seed) + amp * 0.5 * Math.sin(x / (wave * 0.37) + seed * 2)

/** Small seeded random generator so scenery is the same on every load. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const easeOutBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2) }

/** Rocks the hero hops over (world x). */
export const ROCKS = [2100, 4200, 5900, 7600, 10000]
