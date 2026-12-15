import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import { CHAPTERS, WORLD, clamp, groundY, hillY, measure, rng, type Geometry } from './world'
import { createScroll } from './scroll'
import { createHero } from './hero'
import { createSky } from './sky'
import { createChapters } from './chapters'
import { initA11y } from './a11y'
import './walk.css'
import './ambient.css'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!
const NS = 'http://www.w3.org/2000/svg'

// ---- elements ---------------------------------------------------------------------------------
const walk = $('#walk')
const stage = $('.stage')
const hero = $('#hero')
const world = $('#world')
const nav = $('#chapters')
const navLine = $('#nav-line')
const dotsEl = $('#dots')
const live = $('#live')

const pills = CHAPTERS.map((c) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'pill'
  b.dataset.id = c.id
  b.textContent = c.label
  nav.insertBefore(b, navLine)
  return b
})
const dots = CHAPTERS.map((c, i) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'dot'
  b.setAttribute('aria-label', `Go to ${c.label}`)
  b.addEventListener('click', () => goTo(i))
  dotsEl.appendChild(b)
  return b
})

type Layer = { el: HTMLElement; speed: number; top: number } // top = world px the layer's own box starts below the stage top (so each layer is only as tall as its artwork)
const layers: Layer[] = [...document.querySelectorAll<HTMLElement>('.layer[data-speed]')]
  .filter((el) => el.id !== 'world')
  .map((el) => ({ el, speed: parseFloat(el.dataset.speed!), top: 0 }))

let g: Geometry = measure()

function hillPath(width: number, height: number, top: number, amp: number, wave: number, seed: number) {
  const pts: string[] = []
  for (let x = 0; x <= width; x += 40) pts.push(`${x},${hillY(x, top, amp, wave, seed).toFixed(1)}`)
  return `M0,${height} L${pts.join(' L')} L${width},${height} Z`
}

function trees(width: number, top: number, amp: number, wave: number, seed: number, step: number) {
  const r = rng(seed * 31)
  let out = ''
  for (let x = 40; x < width - 40; x += step * (0.6 + r() * 0.9)) {
    const y = hillY(x, top, amp, wave, seed) + 3
    const h = 38 + r() * 40
    if (r() > 0.45) out += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><rect x="-2.5" y="${-h * 0.4}" width="5" height="${h * 0.4}" fill="#4a3b36"/><ellipse cx="0" cy="${-h * 0.7}" rx="${h * 0.34}" ry="${h * 0.42}" fill="var(--tree)"/></g>`
    else out += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><rect x="-2" y="${-h * 0.2}" width="4" height="${h * 0.2}" fill="#4a3b36"/><path d="M0 ${-h} L${h * 0.26} ${-h * 0.2} H${-h * 0.26}Z" fill="var(--tree)"/></g>`
  }
  return out
}

// Clouds and birds are HTML boxes (not SVG shapes) so their drifting runs on the compositor and never repaints the layer.
function cloudsArt(width: number, H: number) {
  const r = rng(5)
  let out = ''
  for (let x = 120; x < width - 120; x += 380 + r() * 380) {
    const y = H * (0.1 + r() * 0.24), s = 0.8 + r() * 0.9
    out += `<div class="cloud-d" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--s:${s.toFixed(2)};animation-duration:${(60 + r() * 50).toFixed(0)}s;animation-delay:${(-r() * 60).toFixed(0)}s"><svg xmlns="${NS}" width="180" height="80" viewBox="-90 -40 180 80" aria-hidden="true"><ellipse cx="0" cy="0" rx="70" ry="22" fill="var(--cloud)"/><ellipse cx="-34" cy="-10" rx="34" ry="24" fill="var(--cloud)"/><ellipse cx="14" cy="-20" rx="40" ry="28" fill="var(--cloud)"/><ellipse cx="46" cy="-4" rx="30" ry="18" fill="var(--cloud)"/></svg></div>`
  }
  for (let i = 0; i < 5; i++) {
    const bx = 400 + i * 900 + r() * 300, by = H * (0.22 + r() * 0.18)
    out += `<div class="bird-d" style="left:${bx.toFixed(0)}px;top:${by.toFixed(0)}px;--d:${(i * 1.3).toFixed(1)}s"><div class="flap"><svg xmlns="${NS}" width="22" height="12" viewBox="-11 -8 22 12" aria-hidden="true"><path d="M-9 0 Q-4.5 -7 0 0 Q4.5 -7 9 0" stroke="#2c2f3a" stroke-width="2" fill="none" stroke-linecap="round"/></svg></div></div>`
  }
  return out
}

const scroll = createScroll(walk)
const sky = createSky(stage)
const heroCtl = createHero(hero)

// ---- Bara's hello: types out on load, then goes once you start walking ----
const greetEl = $('#greet')
const greetText = $('#greet-text')
const GREETING = "Hi, I'm Coach Bara. Shall we take a walk?"
let greetN = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? GREETING.length : 0
let greetTimer = 0
const typeGreet = () => {
  greetText.textContent = GREETING.slice(0, ++greetN)
  scroll.wake()
  if (greetN < GREETING.length) greetTimer = window.setTimeout(typeGreet, 38)
  else greetEl.classList.add('done')
}
greetText.textContent = GREETING.slice(0, greetN)
if (greetN < GREETING.length) greetTimer = window.setTimeout(typeGreet, 900)
else greetEl.classList.add('done')
let greetOff = false
function greetPlace(y: number, x: number, vw: number, s: number, p: number) {
  const off = p > 0.012
  if (off !== greetOff) { greetOff = off; greetEl.classList.toggle('off', off); if (off) { clearTimeout(greetTimer); greetText.textContent = GREETING; greetEl.classList.add('done') } }
  if (off) return
  const left = Math.max(10, Math.min(x - 30, vw - greetEl.offsetWidth - 10))
  greetEl.style.transform = `translate3d(${left}px,${(y - 140 * s - greetEl.offsetHeight).toFixed(1)}px,0)`
}
const chapters = createChapters(world)
const a11y = initA11y({ stage, wake: () => scroll.wake() })

function build() {
  g = measure()
  walk.style.setProperty('--screens', g.vw >= 640 ? '11.5' : '13.8')
  const H = g.vhWorld
  const widthOf = (speed: number) => Math.ceil((WORLD - g.vwWorld) * speed + g.vwWorld) + 80

  for (const L of layers) {
    const id = L.el.dataset.layer
    const w = widthOf(L.speed)
    // crop each layer to the part of the stage its artwork occupies
    const T = id === 'far' ? H * 0.36 : id === 'mid' ? H * 0.46 : id === 'near' ? H * 0.58 : id === 'grass' ? H - 110 : 0
    const hh = id === 'clouds' ? H * 0.5 : H - T
    L.top = T
    L.el.style.width = `${w}px`
    L.el.style.height = `${hh}px`
    const crop = (inner: string) => `<svg xmlns="${NS}" width="${w}" height="${hh}" viewBox="0 ${T} ${w} ${hh}" aria-hidden="true" focusable="false">${inner}</svg>`
    if (id === 'far') L.el.innerHTML = crop(`<path d="${hillPath(w, H, H * 0.5, 50, 420, 1)}" fill="var(--far)"/>`)
    if (id === 'clouds') L.el.innerHTML = cloudsArt(w, H)
    if (id === 'mid') L.el.innerHTML = crop(`<path d="${hillPath(w, H, H * 0.62, 38, 300, 3)}" fill="var(--mid)"/>${trees(w, H * 0.62, 38, 300, 3, 150)}`)
    if (id === 'near') L.el.innerHTML = crop(`<path d="${hillPath(w, H, H * 0.72, 26, 240, 5)}" fill="var(--near)"/>`)
    if (id === 'grass') {
      const r = rng(11)
      let tufts = ''
      for (let x = 30; x < w; x += 120 + r() * 160) {
        const hh = 26 + r() * 34
        tufts += `<path d="M${x},${H} q4,${-hh} 9,0 q4,${-hh * 0.7} 9,0 q5,${-hh * 0.9} 9,0z" fill="var(--grass)"/>`
        if (r() > 0.7) tufts += `<circle cx="${x + 20}" cy="${H - hh - 4}" r="4" fill="#FFE08A"/>`
      }
      L.el.innerHTML = crop(tufts)
    }
  }

  world.style.width = `${WORLD}px`
  world.style.height = `${H}px`
  chapters.build(g)
  sky.rebuild()
  measurePills()
  scroll.remeasure()
  update(lastP, 0, true)
}

// ---- per-frame update --------------------------------------------------------------------------
let lastP = 0
let lastChapter = -1
let pillBox: { x: number; w: number }[] = []
const measurePills = () => { pillBox = pills.map((b) => ({ x: b.offsetLeft, w: b.offsetWidth })) }
let frameInfo = { dy: 0, now: performance.now(), dt: 0.016 }

function update(p: number, _dt: number, force = false) {
  lastP = p
  const s = g.scale
  const dist = p * g.maxDist
  const heroWorldX = dist + g.heroScreenX / s

  for (const L of layers) L.el.style.transform = `translate3d(${(-dist * L.speed * s).toFixed(2)}px,${(L.top * s).toFixed(1)}px,0) scale(${s})`
  world.style.transform = `translate3d(${(-dist * s).toFixed(2)}px,0,0) scale(${s})`

  const h = heroCtl.update({ p, scrollY: 0, ...frameInfo }, heroWorldX, g)
  hero.style.transform = `translate3d(${g.heroScreenX}px,${(h.y * s).toFixed(2)}px,0) scale(${(s * 1.2).toFixed(3)}) rotate(${h.tilt.toFixed(2)}deg)`

  sky.update(p, force)
  chapters.update(heroWorldX, g)
  greetPlace(h.y * s, g.heroScreenX, g.vw, s, p)

  let ci = CHAPTERS.findIndex((c) => heroWorldX >= c.start && heroWorldX < c.end)
  if (ci < 0) ci = heroWorldX < 0 ? 0 : CHAPTERS.length - 1
  const c = CHAPTERS[ci]
  const inCh = clamp((heroWorldX - c.start) / (c.end - c.start), 0, 1)
  if (ci !== lastChapter || force) {
    pills.forEach((b, i) => { b.classList.toggle('on', i === ci); b.setAttribute('aria-current', i === ci ? 'true' : 'false') })
    dots.forEach((d, i) => d.classList.toggle('on', i === ci))
    if (lastChapter >= 0) live.textContent = `Chapter ${ci + 1} of ${CHAPTERS.length}: ${c.label}`
    lastChapter = ci
    stage.dataset.chapter = c.id
    measurePills()
  }
  // pill sizes are measured once (in build), never inside the frame loop: reading them here would force a layout every frame
  const m = pillBox[ci]
  if (m && m.w) {
    navLine.style.width = `${m.w}px`
    navLine.style.transform = `translate3d(${m.x}px,0,0) scaleX(${inCh.toFixed(3)})`
  }
  if (heroCtl.busy()) scroll.wake()
}

// ---- wiring ------------------------------------------------------------------------------------
let cost = { n: 0, ms: 0 } // time spent in our own per-frame work, for the speed check
scroll.on((f) => {
  const t0 = performance.now()
  frameInfo = { dy: f.dy, now: f.now, dt: f.dt }
  update(f.p, f.dt)
  cost.n++; cost.ms += performance.now() - t0
})

// Smooth, eased scrolling (Lenis) on desktop mouse/trackpad, so Bara's walk glides instead of stepping with each
// wheel notch. Phones already scroll smoothly; off with reduced motion. Loaded after the page is up.
type Smooth = { scrollTo(y: number, o?: { immediate?: boolean }): void }
let smooth: Smooth | null = null
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !a11y.reduced()) {
  void Promise.all([import('lenis'), import('lenis/dist/lenis.css')])
    .then(([m]) => { smooth = new m.default({ autoRaf: true, lerp: 0.08 }) })
    .catch(() => { /* plain scrolling is fine */ })
}
const scrollToY = (top: number) => {
  if (smooth) smooth.scrollTo(top)
  else window.scrollTo({ top, behavior: a11y.reduced() ? 'auto' : 'smooth' })
}

function goTo(i: number) {
  const c = CHAPTERS[i]
  const heroX = c.start + 360
  const dist = clamp(heroX - g.heroScreenX / g.scale, 0, g.maxDist)
  scrollToY(scroll.yForP(dist / g.maxDist))
}
pills.forEach((b, i) => b.addEventListener('click', () => goTo(i)))

// Skip: jump to the end of the walk (the door). The page ends there.
for (const id of ['#skip', '#skiplink']) {
  $(id).addEventListener('click', (e) => {
    e.preventDefault()
    scrollToY(document.documentElement.scrollHeight)
  })
}

let rz = 0
window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(build) })
void groundY
build()

// test hook (read-only numbers for the checks in scripts/checks.mjs)
;(window as unknown as { __walk: unknown }).__walk = { amp: () => heroCtl.amp(), geom: () => g, cost: () => { const c = cost; cost = { n: 0, ms: 0 }; return c } }
