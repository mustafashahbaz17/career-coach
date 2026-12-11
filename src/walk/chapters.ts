// Career Coach's six chapters, told as a walk. Props are inline SVG; cards are real HTML with real text and links.
// Reveals are tied to where Bara is, so they reverse when you scroll back. Sample programmes are labelled as samples.
import { CHAPTERS, ROCKS, WORLD, clamp, easeOutBack, groundY, type Geometry } from './world'

const NS = 'http://www.w3.org/2000/svg'

type PlanKey = 'free' | 'pro' | 'premium'
const PLANS: { key: PlanKey; name: string; price: number }[] = [
  { key: 'free', name: 'Free', price: 0 },
  { key: 'pro', name: 'Pro', price: 499 },
  { key: 'premium', name: 'Premium', price: 999 },
]
const PLAN_KEYS: PlanKey[] = ['free', 'pro', 'premium']
const LIMIT_ROWS: [string, string][] = [
  ['cv-review', 'CV reviews'],
  ['coach-message', 'Coach messages'],
  ['interview-voice', 'Voice interview practice'],
  ['negotiation-draft', 'Negotiation email drafts'],
  ['vent-message', 'Vent space messages'],
  ['linkedin-import', 'LinkedIn imports'],
  ['cv-import', 'CV imports'],
  ['onboard-tracks', 'Career track reports'],
  ['opportunity-matches', 'Match refreshes'],
]
// Monthly limits come from the same plan_limits table the home page reads (public, read-only).
let limits: Record<PlanKey, Record<string, number>> | null = null
let limitsState: 'idle' | 'loading' | 'ok' | 'failed' = 'idle'
let onLimits: () => void = () => {}
async function loadLimits() {
  limitsState = 'loading'
  onLimits()
  try {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
    if (!url || !key) throw new Error('not configured')
    const r = await fetch(`${url}/rest/v1/plan_limits?select=plan,feature,monthly_limit`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    if (!r.ok) throw new Error(String(r.status))
    const data = (await r.json()) as { plan: PlanKey; feature: string; monthly_limit: number }[]
    if (!data.length) throw new Error('empty')
    const l: Record<PlanKey, Record<string, number>> = { free: {}, pro: {}, premium: {} }
    for (const row of data) if (l[row.plan]) l[row.plan][row.feature] = row.monthly_limit
    limits = l
    limitsState = 'ok'
  } catch {
    limitsState = 'failed'
  }
  onLimits()
}

type Reveal =
  | { kind: 'grow'; el: HTMLElement; x: number; delay?: number }
  | { kind: 'drop'; el: HTMLElement; x: number; from: number }
  | { kind: 'card'; el: HTMLElement; x: number }
  | { kind: 'swing'; el: HTMLElement; x: number }
  | { kind: 'lights'; els: Element[]; x: number }
  | { kind: 'fade'; el: HTMLElement; x: number }
  | { kind: 'door'; el: HTMLElement; x: number }
type R = Reveal & { side?: number }

const written = new WeakMap<HTMLElement, Record<string, string>>()
function put(el: HTMLElement, prop: 'transform' | 'opacity' | 'visibility', v: string) {
  let m = written.get(el)
  if (!m) written.set(el, (m = {}))
  if (m[prop] === v) return
  m[prop] = v
  el.style[prop] = v
}
const setO = (e: Element, v: number) => (e instanceof HTMLElement ? put(e, 'opacity', String(v)) : e.setAttribute('opacity', String(v)))

export function createChapters(world: HTMLElement) {
  let reveals: R[] = []
  let cards: { el: HTMLElement; x: number }[] = []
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
  const card = (html: string, x: number, bottomFromBase: number, g: Geometry, cls = '') => {
    const d = document.createElement('div')
    d.className = `note ${cls}`
    d.style.left = `${x}px`
    d.style.bottom = `${g.vhWorld - g.baseline + bottomFromBase}px`
    d.innerHTML = html
    world.appendChild(d)
    cards.push({ el: d, x })
    reveals.push({ kind: 'card', el: d, x })
    return d
  }
    const pro = () => `<span class="prem">Premium</span>`
  const growProp = (html: string, x: number, w: number, h: number, g: Geometry, lift = 6, delay = 0) => {
    const el = prop(html, x, w, h, g, lift)
    el.classList.add('grow')
    reveals.push({ kind: 'grow', el, x, delay })
    return el
  }

  function sign(i: number, x: number, g: Geometry, heading: string) {
    void CHAPTERS[i]
    const d = document.createElement('div')
    d.className = 'signpost'
    d.style.left = `${x}px`
    d.style.top = `${groundY(x, g.baseline) - 210}px`
    d.innerHTML = `<div class="sign-card"><h2>${heading}</h2></div><div class="sign-post"></div>`
    world.appendChild(d)
    reveals.push({ kind: 'card', el: d, x })
  }

  function build(g: Geometry) {
    world.innerHTML = ''
    reveals = []
    cards = []
    const B = g.baseline
    const H = g.vhWorld
    const phone = g.vw < 640

    // ground
    const pts: string[] = []
    for (let x = 0; x <= WORLD + 40; x += 20) pts.push(`${x},${groundY(x, B).toFixed(1)}`)
    const ground = document.createElement('div')
    ground.className = 'ground'
    ground.innerHTML = `<svg xmlns="${NS}" width="${WORLD}" height="${H}" viewBox="0 0 ${WORLD} ${H}" aria-hidden="true" focusable="false"><path d="M0,${H} L${pts.join(' L')} L10000,${H} Z" fill="var(--ground)"/></svg>`
    world.appendChild(ground)

    for (const r of ROCKS) prop(`<svg xmlns="${NS}" viewBox="0 0 60 30" width="60" height="30" aria-hidden="true"><path d="M2 30 Q4 12 20 8 Q34 2 46 10 Q58 16 58 30Z" fill="#8c8a91"/><path d="M14 30 Q16 18 28 15 Q22 22 24 30Z" fill="#a7a5ad"/></svg>`, r - 30, 60, 30, g, 2)

    // ---- 01 Hello ----
    const hello = document.createElement('div')
    hello.className = 'hello sky-text'
    hello.style.left = '70px'
    hello.style.top = `${Math.max(80, H * 0.1)}px`
    let li = 0
    const letters = 'Career Coach'.split(' ').map((w) => `<span class="w">${[...w].map((ch) => `<span class="l" style="animation-delay:${(0.15 + li++ * 0.06).toFixed(2)}s">${ch}</span>`).join('')}</span>`).join(' ')
    hello.innerHTML = `<h1 aria-label="Career Coach"><span aria-hidden="true">${letters}</span></h1>
      <p class="role">See which programmes you qualify for, and when they close.</p>
      <p class="pitch">Career Coach checks your CGPA, degree and graduation year against management trainee programmes, internships and scholarships, keeps the ones you save on a deadline board, and helps you tailor your CV and practise the interview.</p>
      <p class="cue"><span aria-hidden="true">↓</span> Scroll to start the walk with Bara</p>`
    world.appendChild(hello)
    prop(GATE, 700, 460, 330, g)

    // ---- 02 Check: eligibility ----
    sign(1, 1330, g, 'What you qualify for')
    growProp(DESK, 1760, 300, 190, g)
    card(`<h3>Eligibility matches</h3>
       <p>Programmes set rules: a minimum CGPA, accepted degrees, a graduation year. Your details are checked against them before anything is ranked, so a 2.9 CGPA won’t be shown a programme that asks for 3.0.</p>
       <p>Each match says why you qualify and what you’re missing.</p>`, 2180, 215, g)

    // ---- 03 Plan: career tracks + tracker ----
    sign(2, 3030, g, 'Plan your applications')
    growProp(PODIUM, 3420, 250, 190, g)
    card(`<h3>Take the interest quiz</h3><p>A few questions about what you enjoy. You get your top three career tracks, each with a reason.</p>`, 3560, 215, g, 'sticky yellow')
    growProp(BOARD, 3950, 360, 250, g)
    card(`<h3>Application tracker</h3><p>Six columns, from Saved to Withdrawn. Each card counts the days to its deadline in Pakistan time, and a card still in Saved turns red three days out. We email you 3 days and 1 day before each deadline.</p>`, 4180, 275, g)

    // ---- 04 Tailor: CV ----
    sign(3, 4850, g, 'Tailor your CV')
    const cv = growProp(CV, 5300, 300, 300, g)
    reveals.push({ kind: 'lights', els: [...cv.querySelectorAll('.hi')], x: 5300 })
    card(`<h3>CV tailoring</h3><p>Upload your CV once. Your browser reads the PDF, and we keep the text, not the file. Pick a role from your tracker, paste the job ad, and you get rewordings line by line, each with a reason.</p>`, 5560, 280, g)
    card(`<h3>Suggestions wait for you</h3><p>A suggestion sits next to your original line until you accept, edit or reject it.</p>`, 5930, 215, g, 'sticky pink')

    // ---- 05 Practise ----
    sign(4, 6630, g, 'Practise and prepare')
    growProp(STAGE, 6980, 260, 220, g)
    card(`<h3>Voice interview practice ${pro()}</h3><p>Pick a company round (Unilever, Reckitt, P&amp;G, Nestlé or BAT), a consulting case or any role. Coach Bara reads each question aloud and you answer out loud. Three AI raters score each answer, and the feedback quotes your own words.</p>`, 7050, 250, g)
    growProp(BUBBLES, 7480, 220, 170, g)
    card(`<h3>Coach chat</h3><p>Ask how to prepare for an assessment centre, how to explain a low CGPA, or which tracker card to work on first.</p>`, 7480, 225, g, 'sticky mint')
    growProp(LETTER, 7900, 220, 150, g)
    card(`<h3>Negotiation email drafts ${pro()}</h3><p>Enter the role, the offer in PKR and what you’d like instead. You get an email to HR in a warm or direct tone, and talking points for a phone call.</p>`, 7900, 170, g)
    growProp(BENCH, 8250, 230, 190, g)
    card(`<h3>Vent space</h3><p>A private chat for rejections, a week of five deadlines, or pressure from home. Coach Bara is an AI, not a counsellor. Rescue 1122 and the Taskeen helpline (0316-8275336) stay on the page.</p>`, 8300, 215, g, 'sticky pink')

    // ---- 06 Plans: the same three plans as the home page ----
    sign(5, 8760, g, 'Pick a plan')
    PLANS.forEach((pl, i) => planCard(pl, i, phone ? [8950, 9560, 10170][i] : [9000, 9560, 10120][i], g))
    fillLimits()

    // ---- 07 Start ----
    sign(6, 11100, g, 'Your turn')
    const door = prop(DOOR, 12040, 190, 300, g, 2)
    door.classList.add('door-prop')
    const hit = document.createElement('a')
    hit.className = 'door-hit'
    hit.href = '/signup'
    hit.setAttribute('aria-label', 'Get started free: create an account')
    hit.style.cssText = door.style.cssText
    world.appendChild(hit)
    card(
      `<h3 class="big">Create a free account</h3>
       <p>Free covers your profile, career tracks, your top 7 matches, a tracker for 10 applications and 2 CV reviews a month. Prices are early estimates we’re testing with students. No card needed.</p>
       <p class="btns"><a class="btn line" href="/walkthrough">See how it works</a></p>`,
      phone ? 11880 : 11520,
      phone ? 350 : 230,
      g,
      'wide',
    )
  }

  // ---- plan cards (same plans, rows and limits as the home page) ----
  const INCLUDED: [string, [string, string, string]][] = [
    ['Profile, interest quiz and career tracks', ['✓', '✓', '✓']],
    ['Matches you’re eligible for', ['Top 7', 'All, with what you’re missing', 'All, with what you’re missing']],
    ['Application tracker', ['Up to 10', 'Unlimited', 'Unlimited']],
    ['Deadline reminder emails', ['✓', '✓', '✓']],
    ['Monday digest email', ['—', '✓', '✓']],
  ]
  function planCard(pl: { key: PlanKey; name: string; price: number }, i: number, x: number, g: Geometry) {
    const rec = pl.key === 'pro'
    const d = card(
      `${rec ? '<span class="plan-badge">Recommended</span>' : ''}<h3>${pl.name}</h3>
       <p class="plan-price"><b>PKR ${pl.price.toLocaleString()}</b> / month${pl.price > 0 ? ', est.' : ''}</p>
       <ul>${INCLUDED.map(([l, v]) => `<li><span>${l}</span><b>${v[i]}</b></li>`).join('')}</ul>
       <h4>Each month</h4><div class="plan-month" data-plan="${pl.key}"></div>
       <a class="btn ${rec ? 'go' : 'line'} full" href="/signup">${pl.key === 'free' ? 'Start free' : 'Start free, upgrade later'}</a>`,
      x,
      168,
      g,
      `plan plan-${pl.key}${rec ? ' rec' : ''}`,
    )
    d.setAttribute('role', 'group')
    d.setAttribute('aria-label', `${pl.name} plan`)
  }
  function fillLimits() {
    for (const el of world.querySelectorAll<HTMLElement>('.plan-month')) {
      const k = el.dataset.plan as PlanKey
      if (limitsState === 'ok' && limits) {
        const rows = LIMIT_ROWS.filter(([f]) => PLAN_KEYS.some((pk) => f in limits![pk]))
        el.innerHTML = `<ul>${rows.map(([f, label]) => { const n = limits![k][f]; return `<li class="${n ? '' : 'off'}"><span>${label}</span><b>${n ? n.toLocaleString() : '—'}</b></li>` }).join('')}</ul>`
      } else if (limitsState === 'failed') {
        el.innerHTML = '<p class="soft">We couldn’t load the monthly limits just now. <button type="button" class="linkish">Try again</button></p>'
        el.querySelector('button')?.addEventListener('click', () => void loadLimits())
      } else el.innerHTML = '<p class="soft">Loading the monthly limits…</p>'
    }
  }
  onLimits = fillLimits
  if (limitsState === 'idle') void loadLimits()

  function update(heroX: number, g: Geometry) {
    const phone = g.vw < 640
    for (const r of reveals) {
      const t = clamp((heroX - r.x + 500) / 400, 0, 1)
      const side = heroX < r.x - 520 ? -1 : heroX > r.x + 60 ? 1 : 0
      if (side !== 0 && r.side === side) continue
      r.side = side
      const k = easeOutBack(t)
      if (reduced.matches) {
        if (r.kind === 'lights') r.els.forEach((e) => setO(e, t > 0.6 ? 1 : 0))
        else put(r.el, 'opacity', String(t))
        continue
      }
      switch (r.kind) {
        case 'grow': {
          const tt = clamp((heroX - r.x + 500 - (r.delay ?? 0) * 400) / 400, 0, 1)
          put(r.el, 'transform', `scaleY(${easeOutBack(tt).toFixed(3)})`)
          put(r.el, 'opacity', String(Math.min(1, tt * 5)))
          break
        }
        case 'drop':
          put(r.el, 'transform', `translate3d(0,${(-(1 - k) * r.from).toFixed(1)}px,0)`)
          put(r.el, 'opacity', String(Math.min(1, t * 4)))
          break
        case 'swing':
          put(r.el, 'transform', `rotate(${((1 - t) * 38 * Math.cos(t * 16)).toFixed(2)}deg)`)
          put(r.el, 'opacity', String(Math.min(1, 0.3 + t * 2)))
          break
        case 'lights': {
          const n = r.els.length
          for (let i = 0; i < n; i++) setO(r.els[i], clamp(t * (n + 3) - i, 0, 1) > 0.5 ? 1 : 0)
          break
        }
        case 'fade':
          put(r.el, 'opacity', String(t))
          break
        case 'door':
          put(r.el, 'transform', `perspective(600px) rotateY(${(-78 * clamp((heroX - r.x + 250) / 250, 0, 1)).toFixed(1)}deg)`)
          break
        case 'card': {
          const near = clamp((340 - (r.x - heroX)) / 80, 0, 1)
          put(r.el, 'transform', `translate3d(0,${((1 - k) * 22).toFixed(1)}px,0) scale(${(0.9 + 0.1 * Math.min(k, 1.05)).toFixed(3)})`)
          put(r.el, 'opacity', String(0.5 + 0.5 * near))
          break
        }
      }
    }
    // on a phone only the card nearest ahead shows
    if (phone) {
      let best: HTMLElement | null = null
      let bd = Infinity
      for (const c of cards) { const d = Math.abs(c.x + 120 - (heroX + 260)); if (d < bd) { bd = d; best = c.el } }
      for (const c of cards) { const on = c.el === best; put(c.el, 'opacity', on ? '1' : '0'); put(c.el, 'visibility', on ? 'visible' : 'hidden') }
    } else for (const c of cards) put(c.el, 'visibility', 'visible')
  }

  return { build, update }
}

// ---- props (original flat drawings) ----
const GATE = `<svg xmlns="${NS}" viewBox="0 0 460 330" width="460" height="330" aria-hidden="true" focusable="false">
 <rect x="20" y="110" width="70" height="220" fill="#B4533C"/><rect x="370" y="110" width="70" height="220" fill="#B4533C"/>
 <path d="M20 110 Q230 -30 440 110 V150 Q230 20 20 150Z" fill="#C0604A"/><rect x="10" y="100" width="90" height="14" fill="#8F3E2E"/><rect x="360" y="100" width="90" height="14" fill="#8F3E2E"/>
 <rect x="120" y="32" width="220" height="56" rx="8" fill="#F6EFD9"/><text x="230" y="56" text-anchor="middle" font-size="19" font-weight="700" fill="#3b2a1a" font-family="system-ui,sans-serif">RECRUITMENT SEASON</text><text x="230" y="76" text-anchor="middle" font-size="14" fill="#5a4a38" font-family="system-ui,sans-serif">final-year entrance</text>
 <g fill="#4a3b36"><rect x="106" y="170" width="6" height="160"/><rect x="348" y="170" width="6" height="160"/></g>
 <g fill="#2F8F83"><circle cx="48" cy="170" r="14"/><circle cx="412" cy="170" r="14"/></g></svg>`
const DESK = `<svg xmlns="${NS}" viewBox="0 0 300 190" width="300" height="190" aria-hidden="true" focusable="false">
 <rect x="20" y="86" width="260" height="14" rx="4" fill="#8a6240"/><rect x="34" y="100" width="12" height="90" fill="#6b4a32"/><rect x="254" y="100" width="12" height="90" fill="#6b4a32"/>
 <rect x="60" y="62" width="64" height="26" rx="4" fill="#F6EFD9"/><path d="M70 76 l8 8 l14 -16" stroke="#1f6f4a" stroke-width="5" fill="none" stroke-linecap="round"/>
 <rect x="170" y="48" width="36" height="40" rx="6" fill="#B4503A"/><rect x="164" y="38" width="48" height="14" rx="4" fill="#8F3E2E"/>
 <rect x="226" y="20" width="6" height="68" fill="#4a3b36"/><path d="M212 20 h34 l-8 18 h-18z" fill="#E8C66A"/></svg>`
const PODIUM = `<svg xmlns="${NS}" viewBox="0 0 250 190" width="250" height="190" aria-hidden="true" focusable="false">
 <rect x="85" y="60" width="80" height="130" rx="6" fill="#E8A93B"/><rect x="5" y="104" width="80" height="86" rx="6" fill="#2F8F83"/><rect x="165" y="124" width="80" height="66" rx="6" fill="#6A5ACD"/>
 <g font-family="system-ui,sans-serif" font-weight="800" font-size="34" fill="#fff" text-anchor="middle"><text x="125" y="118">1</text><text x="45" y="154">2</text><text x="205" y="168">3</text></g>
 <path d="M125 22 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1z" fill="#FFD36B"/></svg>`
const BOARD = (() => {
  const cols = ['Saved', 'Applied', 'Test', 'Interview', 'Offer', 'Closed']
  const heads = cols.map((c, i) => `<rect x="${12 + i * 56}" y="30" width="52" height="22" rx="4" fill="#F6EFD9"/><text x="${38 + i * 56}" y="45" text-anchor="middle" font-size="10" font-weight="700" fill="#3b2a1a" font-family="system-ui,sans-serif">${c}</text>`).join('')
  const stick = (x: number, y: number, c: string, t: string, col = '#3b2a1a') => `<g transform="translate(${x} ${y}) rotate(${(x % 7) - 3})"><rect width="48" height="44" rx="3" fill="${c}"/><text x="24" y="26" text-anchor="middle" font-size="10" font-weight="700" fill="${col}" font-family="system-ui,sans-serif">${t}</text></g>`
  return `<svg xmlns="${NS}" viewBox="0 0 360 250" width="360" height="250" aria-hidden="true" focusable="false">
  <rect x="40" y="100" width="8" height="150" fill="#6b4a32"/><rect x="312" y="100" width="8" height="150" fill="#6b4a32"/>
  <rect x="0" y="4" width="360" height="176" rx="8" fill="#B58B5C" stroke="#8a6240" stroke-width="6"/>${heads}
  ${stick(14, 62, '#FFE08A', '12 days')}${stick(14, 112, '#FFD0A8', '6 days')}${stick(70, 62, '#BFE9D8', 'Sent')}${stick(182, 62, '#C9D4FF', 'Round 2')}${stick(14, 160 - 14, '#F4B4A8', '3 days', '#7a1d10')}
  </svg>`
})()
const CV = `<svg xmlns="${NS}" viewBox="0 0 300 300" width="300" height="300" aria-hidden="true" focusable="false">
 <path d="M60 300 L110 150 M240 300 L190 150 M150 300 V190" stroke="#6b4a32" stroke-width="7" stroke-linecap="round"/>
 <rect x="40" y="6" width="220" height="250" rx="6" fill="#fff" stroke="#DCE6E1" stroke-width="3"/>
 <rect x="62" y="24" width="90" height="12" rx="3" fill="#2b2f3a"/><rect x="62" y="44" width="140" height="6" rx="3" fill="#B9C7C0"/>
 <rect class="hi" x="58" y="68" width="170" height="16" rx="4" fill="#FFE08A" opacity="0"/><rect x="62" y="72" width="160" height="8" rx="3" fill="#8b93a1"/>
 <rect x="62" y="96" width="150" height="8" rx="3" fill="#B9C7C0"/>
 <rect class="hi" x="58" y="114" width="170" height="16" rx="4" fill="#FFE08A" opacity="0"/><rect x="62" y="118" width="170" height="8" rx="3" fill="#8b93a1"/>
 <rect x="62" y="142" width="130" height="8" rx="3" fill="#B9C7C0"/><rect x="62" y="160" width="160" height="8" rx="3" fill="#B9C7C0"/>
 <g class="hi" opacity="0"><rect x="150" y="176" width="108" height="64" rx="8" fill="#F6EFD9" stroke="#8a6240" stroke-width="2"/><rect x="160" y="186" width="88" height="6" rx="3" fill="#8b93a1"/><rect x="160" y="198" width="60" height="6" rx="3" fill="#8b93a1"/>
 <rect x="158" y="214" width="40" height="18" rx="9" fill="#1f6f4a"/><text x="178" y="227" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">Accept</text><rect x="204" y="214" width="46" height="18" rx="9" fill="#fff" stroke="#8a6240"/><text x="227" y="227" text-anchor="middle" font-size="10" font-weight="700" fill="#3b2a1a" font-family="system-ui,sans-serif">Reject</text></g></svg>`
const STAGE = `<svg xmlns="${NS}" viewBox="0 0 260 220" width="260" height="220" aria-hidden="true" focusable="false">
 <rect x="0" y="176" width="260" height="44" rx="6" fill="#8a6240"/><rect x="0" y="170" width="260" height="10" rx="3" fill="#B58B5C"/>
 <path d="M70 170 V70" stroke="#2b2f3a" stroke-width="6" stroke-linecap="round"/><rect x="52" y="40" width="36" height="46" rx="18" fill="#2b2f3a"/><path d="M58 52 h24 M58 62 h24 M58 72 h24" stroke="#6b7280" stroke-width="2"/>
 <circle cx="190" cy="100" r="46" fill="#F6EFD9" stroke="#8a6240" stroke-width="5"/><path d="M190 100 V68" stroke="#2b2f3a" stroke-width="5" stroke-linecap="round"/><path d="M190 100 l22 12" stroke="#B4503A" stroke-width="5" stroke-linecap="round"/><circle cx="190" cy="100" r="5" fill="#2b2f3a"/>
 <rect x="150" y="150" width="80" height="20" rx="4" fill="#2F8F83"/></svg>`
const BUBBLES = `<svg xmlns="${NS}" viewBox="0 0 220 170" width="220" height="170" aria-hidden="true" focusable="false">
 <rect x="10" y="30" width="130" height="50" rx="14" fill="#fff"/><path d="M30 80 l-8 18 l26 -18z" fill="#fff"/><rect x="26" y="46" width="90" height="6" rx="3" fill="#B9C7C0"/><rect x="26" y="58" width="60" height="6" rx="3" fill="#B9C7C0"/>
 <rect x="84" y="94" width="126" height="50" rx="14" fill="#FF8C2F"/><path d="M190 144 l8 18 l-26 -18z" fill="#FF8C2F"/><rect x="100" y="110" width="90" height="6" rx="3" fill="#fff" opacity=".85"/><rect x="100" y="122" width="56" height="6" rx="3" fill="#fff" opacity=".85"/></svg>`
const LETTER = `<svg xmlns="${NS}" viewBox="0 0 220 150" width="220" height="150" aria-hidden="true" focusable="false">
 <rect x="20" y="40" width="180" height="108" rx="8" fill="#F6EFD9" stroke="#8a6240" stroke-width="3"/><path d="M20 46 L110 108 L200 46" stroke="#8a6240" stroke-width="3" fill="none"/>
 <rect x="150" y="2" width="56" height="34" rx="8" fill="#1f6f4a"/><text x="178" y="24" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">PKR</text></svg>`
const BENCH = `<svg xmlns="${NS}" viewBox="0 0 230 190" width="230" height="190" aria-hidden="true" focusable="false">
 <rect x="20" y="104" width="190" height="14" rx="5" fill="#8a6240"/><rect x="26" y="70" width="178" height="12" rx="5" fill="#8a6240"/><rect x="36" y="82" width="8" height="26" fill="#6b4a32"/><rect x="186" y="82" width="8" height="26" fill="#6b4a32"/>
 <rect x="34" y="118" width="10" height="70" fill="#6b4a32"/><rect x="186" y="118" width="10" height="70" fill="#6b4a32"/>
 <rect x="104" y="20" width="6" height="168" fill="#2b2f3a"/><path d="M92 20 h30 l-6 -16 h-18z" fill="#E8C66A"/><circle cx="107" cy="22" r="10" fill="#FFE08A" opacity=".8"/></svg>`
const DOOR = `<svg xmlns="${NS}" viewBox="0 0 190 300" width="190" height="300" aria-hidden="true" focusable="false">
 <path d="M10 300 V96 a85 85 0 0 1 170 0 V300z" fill="#FFE9B0"/><circle cx="95" cy="190" r="70" fill="#FFF6D6" opacity=".8"/>
 <path d="M10 300 V96 a85 85 0 0 1 170 0 V300" fill="none" stroke="#3A4534" stroke-width="12"/>
 <foreignObject x="10" y="10" width="170" height="290"><div xmlns="http://www.w3.org/1999/xhtml" class="leaf" style="width:100%;height:100%;transform-origin:0 50%;background:#FF8C2F;border-radius:80px 80px 0 0;box-shadow:inset 0 0 0 5px rgba(0,0,0,.12);position:relative"><span style="position:absolute;left:0;right:0;top:34%;text-align:center;font:800 27px/1.05 'Bricolage Grotesque Variable',system-ui,sans-serif;color:#3a2210">Get<br>started</span><span style="position:absolute;right:20px;top:62%;width:16px;height:16px;border-radius:50%;background:#FFE9B0"></span></div></foreignObject></svg>`
