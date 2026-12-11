// The six chapters: props drawn as inline SVG, cards that are real HTML (real text, real links), and the reveal
// animations that are tied to where the hero is (so they reverse when you scroll back).
import content from './content.json'
import { CHAPTERS, ROCKS, clamp, easeOutBack, groundY, type Geometry } from './world'

const NS = 'http://www.w3.org/2000/svg'
const isTodo = (s: string) => s.startsWith('TODO')
const clean = (s: string) => s.replace(/^TODO\s*/, '')
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

type Reveal =
  | { kind: 'grow'; el: HTMLElement; x: number; delay?: number }
  | { kind: 'drop'; el: HTMLElement; x: number; from: number }
  | { kind: 'kite'; el: HTMLElement; x: number }
  | { kind: 'card'; el: HTMLElement; x: number }
  | { kind: 'swing'; el: HTMLElement; x: number }
  | { kind: 'lights'; els: SVGElement[]; x: number }
  | { kind: 'fade'; el: HTMLElement; x: number }

type WithLast = { last?: number; side?: number }
// only touch the DOM when a value actually changed
const written = new WeakMap<HTMLElement, Record<string, string>>()
function put(el: HTMLElement, prop: 'transform' | 'opacity' | 'visibility', v: string) {
  let m = written.get(el)
  if (!m) written.set(el, (m = {}))
  if (m[prop] === v) return
  m[prop] = v
  el.style[prop] = v
}

export function createChapters(world: HTMLElement) {
  let reveals: (Reveal & WithLast)[] = []
  let cards: { el: HTMLElement; x: number; ch: string }[] = []
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  const prop = (html: string, x: number, w: number, h: number, g: Geometry, lift = 8) => {
    const d = document.createElement('div')
    d.className = 'prop'
    d.style.left = `${x}px`
    d.style.width = `${w}px`
    d.style.height = `${h}px`
    d.style.top = `${groundY(x + w / 2, g.baseline) - h + lift}px`
    d.innerHTML = html
    world.appendChild(d)
    return d
  }
  const card = (html: string, x: number, bottomFromBase: number, g: Geometry, ch: string, cls = '') => {
    const d = document.createElement('div')
    d.className = `card ${cls}`
    d.dataset.ch = ch
    d.style.left = `${x}px`
    d.style.bottom = `${g.vhWorld - g.baseline + bottomFromBase}px`
    d.innerHTML = html
    world.appendChild(d)
    cards.push({ el: d, x, ch })
    reveals.push({ kind: 'card', el: d, x })
    return d
  }
  const label = (n: number, name: string) => `<span class="lab">${String(n).padStart(2, '0')} · ${name}</span>`

  function sign(i: number, x: number, g: Geometry, heading: string) {
    const c = CHAPTERS[i]
    const d = document.createElement('div')
    d.className = 'signpost'
    d.style.left = `${x}px`
    d.style.top = `${groundY(x, g.baseline) - 210}px`
    d.innerHTML = `<div class="sign-card"><span class="lab">${String(i + 1).padStart(2, '0')} · ${c.label}</span><h2>${heading}</h2></div><div class="sign-post"></div>`
    world.appendChild(d)
    reveals.push({ kind: 'card', el: d, x })
  }

  function build(g: Geometry) {
    world.innerHTML = ''
    reveals = []
    cards = []
    const B = g.baseline
    const H = g.vhWorld

    // ---- the ground itself ----
    const pts: string[] = []
    for (let x = 0; x <= 10040; x += 20) pts.push(`${x},${groundY(x, B).toFixed(1)}`)
    const ground = document.createElement('div')
    ground.className = 'ground'
    ground.innerHTML = `<svg xmlns="${NS}" width="10000" height="${H}" viewBox="0 0 10000 ${H}" aria-hidden="true" focusable="false"><path d="M0,${H} L${pts.join(' L')} L10000,${H} Z" fill="var(--ground)"/><path d="M0,${groundY(0, B) + 6} L${pts.map((p) => { const [x, y] = p.split(','); return `${x},${(parseFloat(y) + 6).toFixed(1)}` }).join(' L')}" fill="none" stroke="rgba(0,0,0,.12)" stroke-width="3"/></svg>`
    world.appendChild(ground)

    // ---- rocks she hops over ----
    for (const r of ROCKS) {
      prop(`<svg xmlns="${NS}" viewBox="0 0 60 30" width="60" height="30" aria-hidden="true"><path d="M2 30 Q4 12 20 8 Q34 2 46 10 Q58 16 58 30Z" fill="#8c8a91"/><path d="M14 30 Q16 18 28 15 Q22 22 24 30Z" fill="#a7a5ad"/></svg>`, r - 30, 60, 30, g, 2)
    }

    // ---- 01 Hello: the big name, and a Lahore house ----
    const hello = document.createElement('div')
    hello.className = 'hello sky-text'
    hello.style.left = '70px'
    hello.style.top = `${Math.max(90, H * 0.12)}px`
    const letters = [...content.name].map((ch, i) => (ch === ' ' ? '<span class="l sp"> </span>' : `<span class="l" style="animation-delay:${(0.15 + i * 0.07).toFixed(2)}s">${esc(ch)}</span>`)).join('')
    hello.innerHTML = `<h1 aria-label="${esc(content.name)}"><span aria-hidden="true">${letters}</span></h1><p class="role">${esc(clean(content.role))}</p><p class="pitch">${esc(clean(content.pitch))}</p><p class="cue"><span aria-hidden="true">↓</span> Scroll to start the walk</p>`
    world.appendChild(hello)
    prop(HOUSE, 560, 560, 300, g)
    const bougain = prop(`<svg xmlns="${NS}" viewBox="0 0 60 60" width="1" height="1"></svg>`, 0, 1, 1, g)
    bougain.remove()

    // ---- 02 Education ----
    sign(1, 1230, g, 'Where I studied')
    const uni = prop(UNI, 1500, 470, 380, g)
    uni.classList.add('grow')
    reveals.push({ kind: 'grow', el: uni, x: 1500 })
    content.education.forEach((e, i) => {
      card(
        `${label(2, 'Education')}<h3>${esc(clean(e.school))}</h3><p>${esc(clean(e.degree))} · ${esc(clean(e.years))}</p><p class="soft">${esc(clean(e.focus))}</p>`,
        2000 + i * 280,
        190,
        g,
        'education',
        'board',
      )
    })

    // ---- 03 Skills: kites on strings, string length = level ----
    sign(2, 2740, g, 'What I can do')
    const kiteColors = ['#E8553D', '#2F8F83', '#E8A93B', '#6A5ACD', '#D6336C', '#3B82C4']
    content.skills.forEach((s, i) => {
      const x = 3000 + i * 340
      const L = 70 + clamp(s.level, 1, 5) * 46
      const W = 150, Hh = L + 90
      const kx = 60 + L * 0.28, ky = Hh - 12 - L
      const kite = prop(
        `<svg xmlns="${NS}" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" aria-hidden="true" focusable="false">
          <path d="M20 ${Hh - 4} Q${kx - 10} ${Hh - L / 2} ${kx} ${ky + 34}" stroke="#5b4a3a" stroke-width="1.6" fill="none"/>
          <g><path d="M${kx} ${ky - 32} L${kx + 26} ${ky + 4} L${kx} ${ky + 34} L${kx - 26} ${ky + 4}Z" fill="${kiteColors[i % kiteColors.length]}"/>
            <path d="M${kx} ${ky - 32} L${kx} ${ky + 34} M${kx - 26} ${ky + 4} H${kx + 26}" stroke="rgba(255,255,255,.55)" stroke-width="1.4"/>
            <path d="M${kx} ${ky + 34} q-10 10 0 20 q10 10 0 20 q-10 10 0 20" stroke="${kiteColors[i % kiteColors.length]}" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>
          <rect x="16" y="${Hh - 12}" width="8" height="14" rx="2" fill="#6b4a32"/></svg>`,
        x,
        W,
        Hh,
        g,
        6,
      )
      kite.classList.add('kite')
      kite.innerHTML = `<div class="sway" style="animation-delay:${-i * 0.9}s">${kite.innerHTML}</div>`
      kite.style.transformOrigin = '20px 100%'
      reveals.push({ kind: 'kite', el: kite, x })
      const dots = Array.from({ length: 5 }, (_, k) => `<i class="${k < s.level ? 'on' : ''}"></i>`).join('')
      card(`<h3>${esc(clean(s.name))}</h3><span class="dots" role="img" aria-label="Level ${s.level} of 5">${dots}</span>`, x + 18, 18, g, 'skills', 'small')
    })

    // ---- 04 Work: shopfronts grow, windows light one by one, a hanging sign swings in ----
    sign(3, 4540, g, 'Where I’ve worked')
    const shops = [
      { x: 4800, w: 200, h: 270, c: '#B9A7D3', awn: '#7C5CA8' },
      { x: 5330, w: 250, h: 340, c: '#EBB66F', awn: '#C4552B' },
      { x: 5660, w: 210, h: 250, c: '#8FBACB', awn: '#2F7A94' },
      { x: 5940, w: 230, h: 310, c: '#D98E8E', awn: '#8A3A3A' },
    ]
    shops.forEach((s, i) => {
      const cols = 3, rows = Math.floor((s.h - 110) / 62)
      let wins = ''
      for (let r = 0; r < rows; r++) for (let cI = 0; cI < cols; cI++) {
        const wx = 22 + cI * ((s.w - 44) / cols) + 6, wy = 24 + r * 62
        wins += `<rect x="${wx}" y="${wy}" width="${(s.w - 44) / cols - 12}" height="40" rx="5" fill="#2c3548"/><rect class="lit" x="${wx}" y="${wy}" width="${(s.w - 44) / cols - 12}" height="40" rx="5" fill="#FFE08A" opacity="0"/>`
      }
      let stripes = ''
      for (let k = 0; k < s.w / 20; k++) stripes += `<rect x="${k * 20}" y="${s.h - 98}" width="10" height="26" fill="#fff" opacity=".85"/>`
      const el = prop(
        `<svg xmlns="${NS}" viewBox="0 0 ${s.w} ${s.h}" width="${s.w}" height="${s.h}" aria-hidden="true" focusable="false"><rect width="${s.w}" height="${s.h}" fill="${s.c}"/><rect x="-4" width="${s.w + 8}" height="14" fill="rgba(0,0,0,.14)"/>${wins}
          <rect y="${s.h - 98}" width="${s.w}" height="26" fill="${s.awn}"/>${stripes}<rect x="${s.w / 2 - 28}" y="${s.h - 66}" width="56" height="66" rx="4" fill="#4a3b36"/><circle cx="${s.w / 2 + 18}" cy="${s.h - 32}" r="3" fill="#E8C66A"/>
          ${i === 1 ? `<rect x="${s.w - 46}" y="-26" width="16" height="30" fill="#6e5a52"/>` : ''}</svg>`,
        s.x,
        s.w,
        s.h,
        g,
        4,
      )
      el.classList.add('grow')
      reveals.push({ kind: 'grow', el, x: s.x, delay: i * 0.12 })
      reveals.push({ kind: 'lights', els: [...el.querySelectorAll<SVGElement>('.lit')], x: s.x + 80 + i * 30 })
      if (i === 1) {
        const sm = document.createElement('div')
        sm.className = 'smoke'
        sm.style.left = `${s.x + s.w - 46}px`
        sm.style.top = `${groundY(s.x, B) - s.h - 6}px`
        sm.innerHTML = '<i></i><i></i><i></i>'
        world.appendChild(sm)
      }
    })
    content.work.forEach((w, i) => {
      const hx = 5080 + i * 10
      const hang = document.createElement('div')
      hang.className = 'hang'
      hang.style.left = `${hx}px`
      hang.style.top = `${groundY(hx, B) - 330}px`
      hang.innerHTML = `<div class="bracket"></div><div class="swinger"><div class="strings"></div>${'<div class="card hanging" data-ch="work">'}${label(4, 'Work')}<h3>${esc(clean(w.role))}</h3><p>${esc(clean(w.company))} · ${esc(clean(w.years))}</p><p class="soft">${esc(clean(w.line))}</p></div></div>`
      world.appendChild(hang)
      const swinger = hang.querySelector<HTMLElement>('.swinger')!
      reveals.push({ kind: 'swing', el: swinger, x: hx })
      cards.push({ el: hang.querySelector<HTMLElement>('.card')!, x: hx, ch: 'work' })
    })

    // ---- 05 Projects: paper lanterns drop in and bob, each carrying a card ----
    sign(4, 6720, g, 'Things I’ve built')
    const lanternX = [7050, 7620, 8120]
    lanternX.forEach((x, i) => {
      const proj = content.projects[i]
      const wrap = document.createElement('div')
      wrap.className = 'lantern'
      wrap.style.left = `${x}px`
      wrap.style.top = `${B - 640 - (i % 2) * 40}px`
      const url = proj && !isTodo(proj.url) ? proj.url : ''
      wrap.innerHTML = `<div class="bob" style="animation-delay:${i * 0.7}s"><svg xmlns="${NS}" viewBox="0 0 90 140" width="90" height="140" aria-hidden="true" focusable="false"><path d="M45 -400 V16" stroke="#5b4a3a" stroke-width="1.5"/><circle cx="45" cy="70" r="62" fill="url(#lg${i})" class="glow"/><rect x="29" y="14" width="32" height="9" rx="3" fill="#7A3A1E"/><ellipse cx="45" cy="64" rx="34" ry="42" fill="${['#E0452B', '#E8A93B', '#D6336C'][i]}"/><path d="M45 22 Q18 64 45 106 Q72 64 45 22Z M45 22 V106 M16 64 H74" stroke="rgba(120,30,10,.45)" stroke-width="2" fill="none"/><rect x="29" y="104" width="32" height="9" rx="3" fill="#7A3A1E"/><path d="M45 113 v20 m-6 -8 l6 8 l6 -8" stroke="#E8C66A" stroke-width="2.4" fill="none" stroke-linecap="round"/><defs><radialGradient id="lg${i}"><stop offset="0" stop-color="#FFB14A" stop-opacity=".55"/><stop offset="1" stop-color="#FFB14A" stop-opacity="0"/></radialGradient></defs></svg>
        ${proj ? `<div class="card hanging proj" data-ch="projects">${label(5, 'Project')}<h3>${esc(proj.title)}</h3><p>${esc(proj.line)}</p>${url ? `<a class="open" href="${esc(url)}" target="_blank" rel="noopener">Open project</a>` : '<span class="soft">Link coming soon</span>'}</div>` : ''}</div>`
      world.appendChild(wrap)
      reveals.push({ kind: 'drop', el: wrap, x, from: 700 })
      const c = wrap.querySelector<HTMLElement>('.card')
      if (c) cards.push({ el: c, x, ch: 'projects' })
    })

    // ---- 06 Contact: a night hilltop with a telescope, string lights and a chai flask ----
    sign(5, 8700, g, 'Say hello')
    const hx = 8960
    const tele = prop(TELESCOPE, 9420, 150, 190, g, 4)
    tele.classList.add('grow')
    reveals.push({ kind: 'grow', el: tele, x: 9420 })
    const flask = prop(FLASK, 9620, 80, 110, g, 4)
    flask.classList.add('grow')
    reveals.push({ kind: 'grow', el: flask, x: 9620 })
    const lights = document.createElement('div')
    lights.className = 'string-lights'
    lights.style.left = `${hx - 30}px`
    lights.style.top = `${groundY(hx, B) - 420}px`
    let bulbs = ''
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, x = 20 + t * 960, y = 30 + Math.sin(t * Math.PI) * 54 + Math.sin(t * Math.PI * 4) * 6
      bulbs += `<circle cx="${x.toFixed(1)}" cy="${(y + 7).toFixed(1)}" r="5" fill="${['#FFD36B', '#FF9B6B', '#FFE9A8'][i % 3]}"/>`
    }
    lights.innerHTML = `<svg xmlns="${NS}" viewBox="0 0 1000 150" width="1000" height="150" aria-hidden="true" focusable="false"><path d="M20 24 Q500 130 980 24" stroke="#2b2f3a" stroke-width="2" fill="none"/>${bulbs}<rect x="14" y="20" width="8" height="130" fill="#4a3b36"/><rect x="978" y="20" width="8" height="130" fill="#4a3b36"/></svg>`
    world.appendChild(lights)
    reveals.push({ kind: 'fade', el: lights, x: hx })
    const emailOk = !isTodo(content.email)
    const links = content.links.map((l) => (isTodo(l.url) ? `<span class="btn off" aria-disabled="true">${esc(l.label)}</span>` : `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`)).join('')
    card(
      `${label(6, 'Contact')}<h3 class="big">${esc(content.contact.headline)}</h3><p>${esc(clean(content.contact.line))}</p>
        <p class="mail"><span id="mail-text">${esc(clean(content.email))}</span></p>
        <p class="btns"><button type="button" class="btn go" id="copy-email" ${emailOk ? '' : 'data-sample="1"'}>Copy email</button>${links}</p><span class="sr-only" id="copy-live" aria-live="polite"></span>`,
      g.vw < 640 ? 9400 : 9020,
      230,
      g,
      'contact',
      'night wide',
    )
    const btn = world.querySelector<HTMLButtonElement>('#copy-email')!
    btn.addEventListener('click', async () => {
      const addr = clean(content.email)
      try { await navigator.clipboard.writeText(addr) } catch {
        const t = document.createElement('textarea'); t.value = addr; t.style.position = 'fixed'; t.style.opacity = '0'
        document.body.appendChild(t); t.select(); try { document.execCommand('copy') } catch { /* ignore */ } t.remove()
      }
      btn.textContent = 'Copied!'
      world.querySelector('#copy-live')!.textContent = 'Email address copied'
      setTimeout(() => { btn.textContent = 'Copy email'; world.querySelector('#copy-live')!.textContent = '' }, 1800)
    })

    // fireflies are drawn in the stage, not here
  }

  /** Per frame: reveal everything relative to where the hero is. */
  function update(heroX: number, g: Geometry) {
    const phone = g.vw < 640
    for (const r of reveals) {
      const t = clamp((heroX - r.x + 500) / 400, 0, 1)
      // before / after its reveal window nothing changes, so apply that end state once and then leave the DOM alone
      const side = heroX < r.x - 520 ? -1 : heroX > r.x + 60 ? 1 : 0
      if (side !== 0 && r.side === side) continue
      r.side = side
      const k = easeOutBack(t)
      if (reduced.matches) {
        const el = 'el' in r ? r.el : null
        if (el) el.style.opacity = String(t)
        if (r.kind === 'lights') r.els.forEach((e) => e.setAttribute('opacity', t > 0.6 ? '1' : '0'))
        continue
      }
      switch (r.kind) {
        case 'grow': {
          const d = r.delay ?? 0
          const tt = clamp((heroX - r.x + 500 - d * 400) / 400, 0, 1)
          put(r.el, 'transform', `scaleY(${easeOutBack(tt).toFixed(3)})`)
          put(r.el, 'opacity', String(Math.min(1, tt * 5)))
          break
        }
        case 'drop':
          put(r.el, 'transform', `translate3d(0,${(-(1 - k) * r.from).toFixed(1)}px,0)`)
          put(r.el, 'opacity', String(Math.min(1, t * 4)))
          break
        case 'kite':
          put(r.el, 'transform', `scale(${Math.max(0, k).toFixed(3)})`)
          put(r.el, 'opacity', String(Math.min(1, t * 4)))
          break
        case 'swing': {
          const a = (1 - t) * 38 * Math.cos(t * 16) + Math.sin(t * 5) * 0
          put(r.el, 'transform', `rotate(${a.toFixed(2)}deg)`)
          put(r.el, 'opacity', String(Math.min(1, 0.3 + t * 2)))
          break
        }
        case 'lights': {
          const n = r.els.length
          for (let i = 0; i < n; i++) r.els[i].setAttribute('opacity', clamp(t * (n + 3) - i, 0, 1) > 0.5 ? '1' : '0')
          break
        }
        case 'fade':
          put(r.el, 'opacity', String(t))
          break
        case 'card': {
          const ahead = r.x - heroX
          const near = clamp((340 - ahead) / 80, 0, 1)
          put(r.el, 'transform', `translate3d(0,${((1 - k) * 22).toFixed(1)}px,0) scale(${(0.9 + 0.1 * Math.min(k, 1.05)).toFixed(3)})`)
          put(r.el, 'opacity', String(0.5 + 0.5 * near))
          break
        }
      }
    }
    // hanging cards (inside swingers / lanterns) dim until you're close; on a phone only the card nearest ahead shows
    const nearest = phone ? cards.reduce<{ el: HTMLElement; d: number } | null>((best, c) => {
      const d = Math.abs(c.x + 120 - (heroX + 260))
      return !best || d < best.d ? { el: c.el, d } : best
    }, null) : null
    for (const c of cards) {
      const hanging = c.el.classList.contains('hanging')
      const ahead = c.x - heroX
      let o = 0.5 + 0.5 * clamp((340 - ahead) / 80, 0, 1)
      if (!hanging && !reduced.matches) o = 0.5 + 0.5 * clamp((340 - ahead) / 80, 0, 1)
      if (phone) o = nearest && nearest.el === c.el ? 1 : 0
      if (hanging || phone) put(c.el, 'opacity', String(o))
      put(c.el, 'visibility', o === 0 ? 'hidden' : 'visible')
    }
  }

  return { build, update }
}

const HOUSE = `<svg xmlns="${NS}" viewBox="0 0 560 300" width="560" height="300" aria-hidden="true" focusable="false">
 <rect x="300" y="226" width="250" height="74" fill="#D9C3A0"/><rect x="294" y="218" width="262" height="12" rx="3" fill="#C4AC86"/>
 <rect x="10" y="70" width="282" height="230" fill="#EBDDBF"/><rect x="2" y="56" width="298" height="20" fill="#D2BC94"/>
 <rect x="196" y="40" width="5" height="18" fill="#6e7a82"/><rect x="226" y="40" width="5" height="18" fill="#6e7a82"/><rect x="186" y="4" width="54" height="40" rx="9" fill="#5E7D8F"/><rect x="186" y="16" width="54" height="5" fill="#4a6676"/><rect x="186" y="28" width="54" height="5" fill="#4a6676"/>
 <path d="M40 160 v-52 a24 24 0 0 1 48 0 v52z" fill="#4B6070"/><path d="M212 160 v-52 a24 24 0 0 1 48 0 v52z" fill="#4B6070"/><rect x="36" y="160" width="56" height="6" fill="#C4AC86"/><rect x="208" y="160" width="56" height="6" fill="#C4AC86"/>
 <rect x="118" y="188" width="62" height="112" rx="4" fill="#7A4E3A"/><circle cx="168" cy="246" r="3.4" fill="#E8C66A"/>
 <g fill="#D6336C"><circle cx="300" cy="210" r="20"/><circle cx="330" cy="204" r="24"/><circle cx="366" cy="212" r="19"/><circle cx="270" cy="150" r="16"/><circle cx="286" cy="176" r="19"/><circle cx="288" cy="122" r="14"/><circle cx="410" cy="212" r="21"/><circle cx="450" cy="208" r="25"/><circle cx="500" cy="212" r="20"/></g>
 <g fill="#EC5C97"><circle cx="318" cy="196" r="14"/><circle cx="352" cy="198" r="13"/><circle cx="434" cy="200" r="14"/><circle cx="478" cy="202" r="12"/><circle cx="282" cy="160" r="10"/></g><g fill="#4C8A55"><circle cx="312" cy="222" r="9"/><circle cx="396" cy="224" r="10"/><circle cx="470" cy="224" r="9"/></g>
 <g><ellipse cx="404" cy="190" rx="22" ry="17" fill="#E08A3C"/><circle cx="420" cy="166" r="13" fill="#E08A3C"/><path d="M410 156 l3 -12 l8 8z M426 152 l8 -8 l2 13z" fill="#E08A3C"/><circle cx="416" cy="166" r="1.8" fill="#2a2230"/><circle cx="425" cy="166" r="1.8" fill="#2a2230"/><path d="M384 194 q-24 4 -22 -18" stroke="#E08A3C" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M395 176 q4 6 0 12 M404 175 q4 6 0 12" stroke="#B96A22" stroke-width="2" fill="none"/></g>
</svg>`

const UNI = (() => {
  let bricks = ''
  for (let r = 0; r < 12; r++) bricks += `<path d="M0 ${200 + r * 14} H470" stroke="rgba(0,0,0,.14)" stroke-width="1.5"/>`
  const win = (x: number, y: number) => `<path d="M${x} ${y + 54} v-34 a15 15 0 0 1 30 0 v34z" fill="#F3E3B8"/><path d="M${x + 15} ${y + 6} v48 M${x} ${y + 34} h30" stroke="#B4533C" stroke-width="2"/>`
  return `<svg xmlns="${NS}" viewBox="0 0 470 380" width="470" height="380" aria-hidden="true" focusable="false">
 <rect x="0" y="180" width="470" height="200" fill="#B4533C"/>${bricks}<rect x="-6" y="172" width="482" height="14" fill="#8F3E2E"/>
 ${win(36, 230)}${win(90, 230)}${win(330, 230)}${win(384, 230)}${win(36, 306)}${win(384, 306)}
 <rect x="170" y="52" width="130" height="328" fill="#C0604A"/><path d="M170 54 L235 -8 L300 54Z" fill="#5C3B34"/><rect x="164" y="48" width="142" height="10" fill="#8F3E2E"/>
 <circle cx="235" cy="104" r="30" fill="#F6F0DE"/><circle cx="235" cy="104" r="26" fill="none" stroke="#B4533C" stroke-width="2"/><path d="M235 104 V84" stroke="#2c2630" stroke-width="3.4" stroke-linecap="round" class="hand-min"/><path d="M235 104 l14 6" stroke="#2c2630" stroke-width="3.4" stroke-linecap="round"/>
 ${win(220, 168)}<path d="M190 380 v-60 a45 45 0 0 1 90 0 v60z" fill="#4a2f2a"/><path d="M235 322 v58" stroke="#2c1c19" stroke-width="2"/>
 <rect x="150" y="372" width="170" height="8" fill="#a4a0a8"/></svg>`
})()

const TELESCOPE = `<svg xmlns="${NS}" viewBox="0 0 150 190" width="150" height="190" aria-hidden="true" focusable="false"><path d="M75 100 L30 188 M75 100 L120 188 M75 100 V188" stroke="#4a3b36" stroke-width="5" stroke-linecap="round"/><g transform="rotate(-32 75 96)"><rect x="12" y="80" width="116" height="26" rx="6" fill="#2F8F83"/><rect x="2" y="84" width="16" height="18" rx="4" fill="#1d6a60"/><rect x="108" y="76" width="26" height="34" rx="5" fill="#E8C66A"/></g><circle cx="75" cy="100" r="7" fill="#E8C66A"/></svg>`
const FLASK = `<svg xmlns="${NS}" viewBox="0 0 80 110" width="80" height="110" aria-hidden="true" focusable="false"><g><path d="M30 20 q-8 -10 0 -18 M42 22 q-8 -10 0 -20" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/></g><rect x="14" y="30" width="36" height="76" rx="9" fill="#C94B3A"/><rect x="14" y="52" width="36" height="8" fill="#F4E4C8"/><rect x="18" y="22" width="28" height="12" rx="4" fill="#4a3b36"/><rect x="50" y="60" width="16" height="30" rx="7" fill="none" stroke="#4a3b36" stroke-width="5"/><rect x="58" y="92" width="18" height="16" rx="3" fill="#F4E4C8"/></svg>`
