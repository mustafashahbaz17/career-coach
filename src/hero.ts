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
<svg class="puppet" xmlns="${SVGNS}" viewBox="0 0 56 130" width="56" height="130" aria-hidden="true" focusable="false">
 <g id="bob">
  <g id="breathe">
   <g id="legBack"><rect x="-4.5" y="0" width="9" height="25" rx="4" fill="#33507C"/>
    <g id="shinBack"><rect x="-4.5" y="22" width="9" height="22" rx="4" fill="#33507C"/><path class="shoe" d="M-5.5 42 h13 q4 0 4 4 v2 h-17 z" fill="#F7F7F2"/><rect class="shoe" x="-5.5" y="47" width="17" height="3" rx="1.5" fill="#CFD3DB"/></g></g>
   <g id="legFront"><rect x="-4.5" y="0" width="9" height="25" rx="4" fill="#3D5A8C"/>
    <g id="shinFront"><rect x="-4.5" y="22" width="9" height="22" rx="4" fill="#3D5A8C"/><path class="shoe" d="M-5.5 42 h13 q4 0 4 4 v2 h-17 z" fill="#FFFFFF"/><rect class="shoe" x="-5.5" y="47" width="17" height="3" rx="1.5" fill="#CFD3DB"/></g></g>
   <g id="armBack"><rect x="-3.5" y="-2" width="7" height="30" rx="3.5" fill="#CF9C78"/><rect x="-3.5" y="-2" width="7" height="15" rx="3.5" fill="#C98F1E"/><circle cx="0" cy="28" r="4" fill="#CF9C78"/></g>
   <g id="torso"><path d="M17 40 Q28 35 39 40 L43 86 Q28 91 13 86 Z" fill="#E2A72E"/><path d="M13.6 82 Q28 87 42.4 82 L43 86 Q28 91 13 86Z" fill="#F0C45A"/><rect x="26" y="38" width="3" height="40" fill="#C98F1E" opacity=".35"/></g>
   <g id="tote"><path d="M-1 0 L10 26" stroke="#B88B54" stroke-width="2.2" stroke-linecap="round" fill="none"/>
     <g class="tote-sway"><rect x="3" y="24" width="22" height="25" rx="3" fill="#EFE4CC"/><rect x="3" y="31" width="22" height="4" fill="#2F8F83"/><path d="M8 24 q6 -9 12 0" stroke="#B88B54" stroke-width="2" fill="none"/></g></g>
   <g id="head">
    <path id="pony" d="M13 24 Q3 30 6 50 Q8 56 11 49 Q10 38 17 31Z" fill="#2A2230"/>
    <circle cx="28" cy="21" r="19" fill="#E7B08A"/>
    <path d="M9 22 Q8 2 28 2 Q47 3 47 19 Q40 9 28 11 Q17 12 14 30 Q9 29 9 22Z" fill="#2A2230"/>
    <g id="eyes" class="eyes"><circle cx="29" cy="23" r="1.9" fill="#2A2230"/><circle cx="40" cy="23" r="1.9" fill="#2A2230"/></g>
    <circle cx="29" cy="23" r="6" fill="none" stroke="#2A2230" stroke-width="1.4"/><circle cx="40" cy="23" r="6" fill="none" stroke="#2A2230" stroke-width="1.4"/><path d="M35 23 h-0" stroke="#2A2230" stroke-width="1.4"/>
    <path d="M32 33 q4 3 8 0" stroke="#9A5B3C" stroke-width="1.6" fill="none" stroke-linecap="round"/>
   </g>
   <g class="wave"><g id="armFront"><rect x="-3.5" y="-2" width="7" height="30" rx="3.5" fill="#E7B08A"/><rect x="-3.5" y="-2" width="7" height="15" rx="3.5" fill="#E2A72E"/><circle cx="0" cy="28" r="4" fill="#E7B08A"/></g></g>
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
  legB.setAttribute('transform', `translate(24 ${HIP_Y})`)
  legF.setAttribute('transform', `translate(31 ${HIP_Y})`)
  armB.setAttribute('transform', 'translate(24 44)')
  armF.setAttribute('transform', 'translate(28 44)')
  tote.setAttribute('transform', 'translate(34 42)')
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

    // sitting down at the very end: thighs forward, shins hanging
    aF = lerp(aF, -88, sit); aB = lerp(aB, -82, sit)
    bF = lerp(bF, 88, sit); bB = lerp(bB, 96, sit)
    armFa = lerp(armFa, -28, sit); armBa = lerp(armBa, 10, sit)

    // plant the feet: lowest foot's vertical reach decides how far the body drops
    const reach = (a: number, b: number) => THIGH * Math.cos(rad(a)) + SHIN * Math.cos(rad(a + b))
    const drop = LEG - Math.max(reach(aF, bF), reach(aB, bB))

    rot(legF, aF, 0, 0, 31, HIP_Y); rot(shinF, bF, 0, THIGH, 0, 0)
    rot(legB, aB, 0, 0, 24, HIP_Y); rot(shinB, bB, 0, THIGH, 0, 0)
    rot(armF, armFa, 0, 0, 28, 44); rot(armB, armBa, 0, 0, 24, 44)
    rot(tote, toteA, 0, 0, 34, 42)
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
    busy = walking || amp > 0.002 || face !== dir
    return { y: gy, tilt }
  }
  return {
    update,
    /** true while something is still easing, so the frame loop should keep going */
    busy: () => busy,
    amp: () => ampOut,
  }
}
