// Sky, light and colour. Palette keys are interpolated in OKLCH (so dawn -> noon -> dusk stays clean instead of going
// muddy), then written to CSS custom properties that every layer's fills use. Also positions the sun, moon and stars.
import { clamp, rng, smooth } from './world'

type Lab = [number, number, number]
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const fromLin = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)

function hexToLab(hex: string): Lab {
  const n = parseInt(hex.slice(1), 16)
  const r = toLin(((n >> 16) & 255) / 255), g = toLin(((n >> 8) & 255) / 255), b = toLin((n & 255) / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
function labToHex([L, a, b]: Lab): string {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
  const ch = (v: number) => Math.round(clamp(fromLin(clamp(v, 0, 1)), 0, 1) * 255)
  const r = ch(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const g = ch(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const bl = ch(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)
}
const toLch = ([L, a, b]: Lab): Lab => [L, Math.hypot(a, b), Math.atan2(b, a)]
const fromLch = ([L, C, H]: Lab): Lab => [L, C * Math.cos(H), C * Math.sin(H)]
function mixLch(x: Lab, y: Lab, t: number): Lab {
  const a = toLch(x), b = toLch(y)
  let dh = b[2] - a[2]
  if (dh > Math.PI) dh -= 2 * Math.PI
  if (dh < -Math.PI) dh += 2 * Math.PI
  // near-greys have no meaningful hue: don't swing round the wheel for them
  const h = a[1] < 0.01 ? b[2] : b[1] < 0.01 ? a[2] : a[2] + dh * t
  return fromLch([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, h])
}
const mixLab = (x: Lab, y: Lab, t: number): Lab => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]

// p, sky top, sky bottom, mid hills, ground
const KEYS: [number, string, string, string, string][] = [
  [0.0, '#F6C9B0', '#FCE8D2', '#C99BA8', '#8E6E86'], // dawn
  [0.18, '#9FD6E8', '#F3F0DA', '#8FBF9A', '#5E9A6B'], // morning
  [0.45, '#5FB2E6', '#DDF0F7', '#6FAE78', '#4C8A55'], // noon
  [0.7, '#F29E6B', '#FFD9A0', '#C07A5A', '#7A4E45'], // golden
  [0.85, '#4A3D7A', '#C2708A', '#5B4677', '#3B2E55'], // dusk
  [1.0, '#0E1433', '#2A2F66', '#1E2550', '#121733'], // night
]
const LABS = KEYS.map(([p, a, b, c, d]) => ({ p, v: [hexToLab(a), hexToLab(b), hexToLab(c), hexToLab(d)] as Lab[] }))

/** Palette at progress p: [skyTop, skyBottom, mid, ground] as OKLab triples. */
export function palette(p: number): Lab[] {
  let i = 0
  while (i < LABS.length - 2 && p > LABS[i + 1].p) i++
  const a = LABS[i], b = LABS[i + 1]
  const t = smooth(0, 1, clamp((p - a.p) / (b.p - a.p), 0, 1))
  return a.v.map((c, k) => mixLch(c, b.v[k], t))
}

export function colours(p: number) {
  const [top, bottom, mid, ground] = palette(p)
  const night = smooth(0.62, 0.95, p)
  const far = mixLab(mid, bottom, 0.5)
  const near = mixLab(mid, ground, 0.5)
  const grass: Lab = [ground[0] * 0.86, ground[1], ground[2]]
  const tree: Lab = mixLab(mid, hexToLab('#173a2a'), 0.45)
  const cloud = mixLab(hexToLab('#FFFFFF'), top, night * 0.7)
  // ink flips from dark to light as the sky darkens (by lightness of the upper sky)
  const dark = hexToLab('#1F2430'), light = hexToLab('#F4F1FF')
  const ink = mixLab(light, dark, smooth(0.5, 0.68, top[0]))
  return {
    '--sky-top': labToHex(top), '--sky-bottom': labToHex(bottom), '--far': labToHex(far), '--mid': labToHex(mid), '--near': labToHex(near),
    '--ground': labToHex(ground), '--grass': labToHex(grass), '--tree': labToHex(tree), '--cloud': labToHex(cloud), '--ink': labToHex(ink),
    night,
  }
}

const NS = 'http://www.w3.org/2000/svg'

export function createSky(stage: HTMLElement) {
  const starsEl = stage.querySelector<HTMLElement>('#stars')!
  const sun = stage.querySelector<HTMLElement>('#sun')!
  const moon = stage.querySelector<HTMLElement>('#moon')!
  const shoot = stage.querySelector<HTMLElement>('#shooting')!
  let last = -1
  let w = 0, h = 0

  function buildStars() {
    w = window.innerWidth; h = window.innerHeight
    const r = rng(7)
    // three sheets of stars; each sheet twinkles as a whole (cheap) with its own timing
    let html = ''
    for (let k = 0; k < 3; k++) {
      let s = ''
      for (let i = 0; i < 38; i++) {
        const x = r() * w, y = r() * h * 0.62, rr = 0.6 + r() * 1.5
        s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(2)}" fill="#fff"/>`
      }
      html += `<div class="star-sheet" style="animation-delay:${-k * 1.2}s"><svg xmlns="${NS}" width="${w}" height="${h}" aria-hidden="true">${s}</svg></div>`
    }
    starsEl.innerHTML = html
  }
  buildStars()

  function update(p: number, force = false) {
    // colours: changing them repaints the big hill layers, so apply them in small fixed steps instead of every frame
    // (a fixed grid, so the same position always gives the same colours whichever way you got there)
    const q = clamp(Math.round(p / 0.004) * 0.004, 0, 1)
    if (force || q !== last) {
      last = q
      const c = colours(q)
      for (const [k, v] of Object.entries(c)) if (k.startsWith('--')) stage.style.setProperty(k, v as string)
      stage.style.setProperty('--night', c.night.toFixed(3))
      starsEl.style.opacity = smooth(0.75, 0.9, q).toFixed(3)
      shoot.classList.toggle('on', q > 0.9)
    }
    // sun and moon move smoothly (transform only, so they are cheap)
    const hz = h * 0.5
    const t = clamp(p / 0.78, 0, 1)
    const sx = w * (0.1 + 0.8 * t)
    const sy = hz + 70 - (hz - 30) * Math.sin(Math.PI * t) * 0.95
    sun.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)`
    sun.style.opacity = p < 0.8 ? '1' : '0'
    const m = clamp((p - 0.82) / 0.18, 0, 1)
    const mx = w * (0.78 - 0.2 * m), my = hz + 80 - (hz - 20) * smooth(0, 1, m) * 0.85
    moon.style.transform = `translate3d(${mx.toFixed(1)}px,${my.toFixed(1)}px,0)`
    moon.style.opacity = m > 0 ? '1' : '0'
  }

  return { update, rebuild: () => { buildStars(); update(last < 0 ? 0 : last, true) } }
}
