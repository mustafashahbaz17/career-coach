import content from './content.json'
import { CHAPTERS, WORLD, BASE, clamp, groundY, measure, type Geometry } from './world'
import { createScroll } from './scroll'
import './styles.css'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!
const NS = 'http://www.w3.org/2000/svg'

// ---- text from content.json -------------------------------------------------------------------
const isTodo = (s: string) => s.startsWith('TODO')
const clean = (s: string) => (isTodo(s) ? s.replace(/^TODO\s*/, '') : s)

$('#bar-name').textContent = content.name
$('#foot-name').textContent = content.name
$('#foot-role').textContent = `${clean(content.role)} · ${content.city}`
$('#foot-email').textContent = clean(content.email)
$<HTMLAnchorElement>('#foot-email').href = `mailto:${clean(content.email)}`
$('#foot-links').innerHTML = content.links
  .map((l) => `<a href="${isTodo(l.url) ? '#' : l.url}" rel="noopener">${l.label}</a>`)
  .join('')

// ---- elements ---------------------------------------------------------------------------------
const walk = $('#walk')
const stage = $('.stage')
const hero = $('#hero')
const world = $('#world')
const nav = $('#chapters')
const navLine = $('#nav-line')

// ---- nav pills --------------------------------------------------------------------------------
const pills = CHAPTERS.map((c) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'pill'
  b.dataset.id = c.id
  b.textContent = c.label
  nav.appendChild(b)
  return b
})

// ---- layers -----------------------------------------------------------------------------------
type Layer = { el: HTMLElement; speed: number }
const layers: Layer[] = [...document.querySelectorAll<HTMLElement>('.layer[data-speed]')].map((el) => ({
  el,
  speed: parseFloat(el.dataset.speed!),
}))

let g: Geometry = measure()

/** A wavy hill silhouette as an SVG path across `width` world px, with its top edge around `top`. */
function hillPath(width: number, height: number, top: number, amp: number, wave: number, seed: number) {
  const pts: string[] = []
  for (let x = 0; x <= width; x += 40) {
    const y = top + amp * Math.sin(x / wave + seed) + amp * 0.5 * Math.sin(x / (wave * 0.37) + seed * 2)
    pts.push(`${x},${y.toFixed(1)}`)
  }
  return `M0,${height} L${pts.join(' L')} L${width},${height} Z`
}

function svg(w: number, h: number, inner: string, cls = '') {
  return `<svg class="${cls}" xmlns="${NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${inner}</svg>`
}

/** (Re)build the layer artwork for the current viewport. Cheap enough to run on resize. */
function build() {
  g = measure()
  walk.style.setProperty('--screens', g.vw >= 640 ? '10' : '12')
  const H = g.vhWorld
  const widthOf = (speed: number) => Math.ceil((WORLD - g.vwWorld) * speed + g.vwWorld) + 80

  for (const L of layers) {
    const id = L.el.dataset.layer
    const w = widthOf(L.speed)
    L.el.style.width = `${w}px`
    L.el.style.height = `${H}px`
    if (id === 'far') L.el.innerHTML = svg(w, H, `<path d="${hillPath(w, H, H * 0.52, 46, 380, 1)}" fill="var(--far)"/>`)
    if (id === 'mid') L.el.innerHTML = svg(w, H, `<path d="${hillPath(w, H, H * 0.62, 38, 300, 3)}" fill="var(--mid)"/>`)
    if (id === 'near') L.el.innerHTML = svg(w, H, `<path d="${hillPath(w, H, H * 0.72, 26, 240, 5)}" fill="var(--near)"/>`)
    if (id === 'grass') {
      let tufts = ''
      for (let x = 60; x < w; x += 170) tufts += `<path d="M${x},${H} q6,-34 12,0 q6,-22 12,0 q6,-30 12,0z" fill="var(--grass)"/>`
      L.el.innerHTML = svg(w, H, tufts)
    }
  }

  // the world layer: the ground drawn from groundY(), plus a placeholder signpost per chapter
  const wpts: string[] = []
  for (let x = 0; x <= WORLD + 40; x += 20) wpts.push(`${x},${groundY(x, g.baseline).toFixed(1)}`)
  let posts = ''
  for (const c of CHAPTERS) {
    const x = c.start + 80
    const y = groundY(x, g.baseline)
    posts += `<g transform="translate(${x} ${y})"><rect x="-4" y="-150" width="8" height="150" fill="#6b4a32"/><rect x="-6" y="-190" width="190" height="52" rx="8" fill="#fff8ec"/><text x="8" y="-157" font-size="26" font-weight="600" fill="#2b2f3a" font-family="system-ui,sans-serif">${CHAPTERS.indexOf(c) + 1} · ${c.label}</text></g>`
  }
  // a tick every 500 px, handy for checking parallax and that the hero is planted
  let ticks = ''
  for (let x = 0; x <= WORLD; x += 500) ticks += `<rect x="${x}" y="${groundY(x, g.baseline) - 18}" width="4" height="18" fill="rgba(0,0,0,.35)"/>`
  world.style.width = `${WORLD}px`
  world.style.height = `${H}px`
  world.innerHTML = svg(
    WORLD,
    H,
    `<path d="M0,${H} L${wpts.join(' L')} L${WORLD},${H} Z" fill="var(--ground)"/>${ticks}${posts}`,
  )

  hero.style.setProperty('--hero-scale', String(g.scale))
  scroll.remeasure()
  update(lastP, true)
}

// ---- per-frame update --------------------------------------------------------------------------
let lastP = 0
let lastChapter = -1
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
void smooth

function update(p: number, force = false) {
  lastP = p
  const dist = p * g.maxDist
  const heroWorldX = dist + g.heroScreenX / g.scale
  const s = g.scale

  for (const L of layers) L.el.style.transform = `translate3d(${(-dist * L.speed * s).toFixed(2)}px,0,0) scale(${s})`
  world.style.transform = `translate3d(${(-dist * s).toFixed(2)}px,0,0) scale(${s})`

  // hero: feet on the ground, a small tilt with the slope (round 2 adds the walk cycle)
  const gy = groundY(heroWorldX, g.baseline)
  const hero_h = 130
  hero.style.transform = `translate3d(${g.heroScreenX}px,${(gy * s).toFixed(2)}px,0) scale(${s})`
  hero.style.setProperty('--hero-h', `${hero_h}px`)

  // sky is a placeholder gradient in round 1
  stage.style.setProperty('--p', p.toFixed(4))

  // nav: current chapter + progress inside it
  let ci = CHAPTERS.findIndex((c) => heroWorldX >= c.start && heroWorldX < c.end)
  if (ci < 0) ci = heroWorldX < 0 ? 0 : CHAPTERS.length - 1
  const c = CHAPTERS[ci]
  const inCh = clamp((heroWorldX - c.start) / (c.end - c.start), 0, 1)
  if (ci !== lastChapter || force) {
    pills.forEach((b, i) => { b.classList.toggle('on', i === ci); b.setAttribute('aria-current', i === ci ? 'true' : 'false') })
    lastChapter = ci
  }
  const pill = pills[ci]
  navLine.style.transform = `translate3d(${pill.offsetLeft}px,0,0) scaleX(${(pill.offsetWidth * inCh) / 100})`
  navLine.style.width = '100px'
}

// ---- wiring ------------------------------------------------------------------------------------
const scroll = createScroll(walk)
scroll.on((f) => update(f.p))

pills.forEach((b, i) => {
  b.addEventListener('click', () => {
    const c = CHAPTERS[i]
    const heroX = c.start + 320
    const dist = clamp(heroX - g.heroScreenX / g.scale, 0, g.maxDist)
    window.scrollTo({ top: scroll.yForP(dist / g.maxDist), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
})

$('#skip').addEventListener('click', (e) => {
  e.preventDefault()
  $('#footer').scrollIntoView({ behavior: 'smooth' })
})

let rz = 0
window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(build) })
void BASE
build()
