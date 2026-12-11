// The character: an SVG puppet (about 56 x 130 px) made of nested groups, one per joint.
// root > bob > { legBack > shinBack, legFront > shinFront, armBack, torso, tote, head > eyes, armFront }
// Joint angles come from where she is in the world (phase), times `amp`, which eases to 1 while the page scrolls and
// back to 0 about 250 ms after it stops. Feet are planted: the body is lowered by however far the lowest foot is above the ground.
import { ROCKS, clamp, groundY, slopeAt, smooth, type Geometry } from './world'
import type { Frame } from './scroll'

const SVGNS = 'http://www.w3.org/2000/svg'
const THIGH = 24
const SHIN = 26
const LEG = THIGH + SHIN
const rad = (d: number) => (d * Math.PI) / 180
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const ART = `
<svg class="puppet" xmlns="${SVGNS}" viewBox="0 0 64 130" width="64" height="130" aria-hidden="true" focusable="false">
 <g id="bob">
  <g id="breathe">
   <g id="legBack"><rect x="-4.5" y="0" width="9" height="25" rx="4" fill="#8A5A33"/>
    <g id="shinBack"><rect x="-4.5" y="22" width="9" height="22" rx="4" fill="#8A5A33"/><path class="shoe" d="M-5.5 42 h13 q4 0 4 4 v2 h-17 z" fill="#4A2F1C"/><rect class="shoe" x="-5.5" y="47" width="17" height="3" rx="1.5" fill="#33200f"/></g></g>
   <g id="legFront"><rect x="-4.5" y="0" width="9" height="25" rx="4" fill="#9A6A40"/>
    <g id="shinFront"><rect x="-4.5" y="22" width="9" height="22" rx="4" fill="#9A6A40"/><path class="shoe" d="M-5.5 42 h13 q4 0 4 4 v2 h-17 z" fill="#5A3A22"/><rect class="shoe" x="-5.5" y="47" width="17" height="3" rx="1.5" fill="#33200f"/></g></g>
   <g id="armBack"><rect x="-3.5" y="-2" width="7" height="30" rx="3.5" fill="#8A5A33"/><rect x="-3.5" y="-2" width="7" height="16" rx="3.5" fill="#0B5847"/><circle cx="0" cy="28" r="4" fill="#8A5A33"/></g>
   <g id="torso"><ellipse cx="28" cy="66" rx="22" ry="28" fill="#B57E4B"/><path d="M8 52 Q28 40 48 52 L52 90 Q28 96 5 90 Z" fill="#0F6E5A"/><path d="M36 46 L44 66 L50 52 Z" fill="#0B5847"/><path d="M20 90 Q28 93 50 90" stroke="#0B5847" stroke-width="2" fill="none" opacity=".5"/></g>
   <g id="tote"><path d="M0 0 L6 20" stroke="#FF8A1F" stroke-width="2.6" stroke-linecap="round" fill="none"/><g class="tote-sway"><rect x="1" y="18" width="11" height="14" rx="2.5" fill="#fff" stroke="#DCE6E1"/><rect x="3.5" y="22" width="6" height="2" rx="1" fill="#0F6E5A"/><rect x="3.5" y="26" width="4" height="1.6" rx=".8" fill="#B9C7C0"/></g></g>
   <g id="head">
    <ellipse cx="25" cy="8" rx="5.5" ry="5" fill="#8A5A33"/><ellipse cx="25" cy="9" rx="2.6" ry="2.2" fill="#6E4527"/>
    <path d="M14 22 Q14 4 32 4 H46 Q62 4 64 17 V28 Q64 41 48 41 H30 Q14 41 14 22Z" fill="#B57E4B"/>
    <path d="M20 12 Q28 5 42 6" stroke="#C99560" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/>
    <path d="M38 16 H58 Q64 16 64 24 V30 Q64 40 53 40 H41Z" fill="#94623A"/>
    <path d="M57 14 H63 Q66 14 65 19 Q63 24 58 23 Q55 21 57 14Z" fill="#4A2F1C"/>
    <g id="eyes" class="eyes"><circle cx="44" cy="15" r="2.3" fill="#2A1B10"/><circle cx="44.8" cy="14.2" r=".7" fill="#fff"/></g>
    <path d="M40 11 Q44 8.5 48 11" stroke="#6E4527" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="40" cy="26" r="3.6" fill="#E39A78" opacity=".65"/>
    <path d="M47 33 q5 3 9 0" stroke="#4A2F1C" stroke-width="1.6" fill="none" stroke-linecap="round"/>
   </g>
   <g class="wave"><g id="armFront"><rect x="-3.5" y="-2" width="7" height="30" rx="3.5" fill="#9A6A40"/><rect x="-3.5" y="-2" width="7" height="16" rx="3.5" fill="#0F6E5A"/><circle cx="0" cy="28" r="4" fill="#9A6A40"/>
     <g transform="translate(-1 14) rotate(8)"><rect x="0" y="0" width="15" height="20" rx="2.5" fill="#fff" stroke="#DCE6E1"/><rect x="4" y="-3" width="7" height="4" rx="1" fill="#94623A"/><path d="M3.5 12 l3 3 l6 -7" stroke="#0F6E5A" stroke-width="2" fill="none" stroke-linecap="round"/></g></g></g>
  </g>
 </g>
</svg>`

export function createHero(el: HTMLElement) {
  el.innerHTML = `<div class="hero-flip">${ART}</div>`
  const flip = el.firstElementChild as HTMLElement
  const q = (id: string) => el.querySelector<SVGGElement>(`#${id}`)!
  const bob = q('bob'), legB = q('legBack'), shinB = q('shinBack'), legF = q('legFront'), shinF = q('shinFront')
  const armB = q('armBack'), armF = q('armFront'), tote = q('tote')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  // pivots in the puppet's own 56 x 130 box
  const HIP_Y = 80
  legB.setAttribute('transform', `translate(26 ${HIP_Y})`)
  legF.setAttribute('transform', `translate(38 ${HIP_Y})`)
  armB.setAttribute('transform', 'translate(26 46)')
  armF.setAttribute('transform', 'translate(36 46)')
  tote.setAttribute('transform', 'translate(42 48)')
  const rot = (g: SVGGElement, a: number, cx: number, cy: number, tx = 0, ty = 0) => g.setAttribute('transform', `translate(${tx} ${ty}) rotate(${a.toFixed(2)} ${cx} ${cy})`)

  let amp = 0
  let face = 1 // eased facing: +1 right, -1 left
  let dir = 1
  let lastMove = 0
  let ampOut = 0
  let busy = false

  /** Returns the hero's world transform pieces for this frame. */
  function update(f: Frame, heroWorldX: number, g: Geometry) {
    const moving = f.dy !== 0
    if (moving) { lastMove = f.now; dir = f.dy > 0 ? 1 : -1 }
    const sit = smooth(0.97, 1, f.p)
    const walking = !reduced.matches && sit < 0.5 && f.now - lastMove < 90
    const target = walking ? 1 : 0
    amp += (target - amp) * (1 - Math.exp(-f.dt * 26))
    if (Math.abs(amp - target) < 0.002) amp = target
    ampOut = amp
    face += (dir - face) * (1 - Math.exp(-f.dt / 0.04))
    if (Math.abs(dir - face) < 0.003) face = dir

    const phase = (heroWorldX / 70) * Math.PI * 2
    const A = amp
    // swing angles (deg, positive = clockwise = foot swings backward)
    let aF = Math.sin(phase) * 22 * A
    let aB = Math.sin(phase + Math.PI) * 22 * A
    let bF = Math.max(0, -Math.cos(phase)) * 28 * A
    let bB = Math.max(0, -Math.cos(phase + Math.PI)) * 28 * A
    let armFa = -Math.sin(phase) * 18 * A
    let armBa = Math.sin(phase) * 18 * A
    const toteA = Math.sin(phase + 0.8) * 8 * A

    // at the door (the last 3%): stand and wave
    armFa = lerp(armFa, -158 + Math.sin(f.now / 120) * 14, sit)

    // plant the feet: lowest foot's vertical reach decides how far the body drops
    const reach = (a: number, b: number) => THIGH * Math.cos(rad(a)) + SHIN * Math.cos(rad(a + b))
    const drop = LEG - Math.max(reach(aF, bF), reach(aB, bB))

    rot(legF, aF, 0, 0, 38, HIP_Y); rot(shinF, bF, 0, THIGH, 0, 0)
    rot(legB, aB, 0, 0, 26, HIP_Y); rot(shinB, bB, 0, THIGH, 0, 0)
    rot(armF, armFa, 0, 0, 36, 46); rot(armB, armBa, 0, 0, 26, 46)
    rot(tote, toteA, 0, 0, 42, 48)
    bob.setAttribute('transform', `translate(0 ${drop.toFixed(2)})`)

    // hops over rocks
    let hop = 0
    for (const r of ROCKS) {
      const d = heroWorldX - r
      if (Math.abs(d) < 40) hop = Math.max(hop, Math.sin((Math.PI * (d + 40)) / 80) * 26)
    }
    // tilt with the slope
    const tilt = clamp((Math.atan(slopeAt(heroWorldX, g.baseline)) * 180) / Math.PI * 0.8, -10, 10)
    const gy = groundY(heroWorldX, g.baseline) - hop
    flip.style.transform = `scaleX(${face.toFixed(3)})`
    busy = walking || amp > 0.002 || face !== dir || sit > 0.01
    return { y: gy, tilt }
  }
  return {
    update,
    /** true while something is still easing, so the frame loop should keep going */
    busy: () => busy,
    amp: () => ampOut,
  }
}
