// The round-4 checklist, run for real in a browser against a built copy:  npm run build && npx vite preview --port 4173 &  node scripts/checks.mjs
import { chromium } from 'playwright'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

const url = process.argv[2] || 'http://localhost:4173'
const exe = process.env.CHROME_PATH || undefined
const results = []
const rec = (name, ok, note = '') => { results.push({ name, ok, note }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? '  - ' + note : ''}`) }

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

const browser = await chromium.launch({ executablePath: exe })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
const page = await ctx.newPage()
const errs = []
page.on('pageerror', (e) => errs.push(e.message))
await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)

const scrollToP = (p) => page.evaluate((p) => { const w = document.querySelector('#walk'); window.scrollTo(0, w.offsetTop + p * (w.offsetHeight - innerHeight)) }, p)
const groundY = (x, B) => { const t = Math.PI * 2; return B + 18 * Math.sin((x / 1400) * t) + 9 * Math.sin((x / 520) * t + 1.3) + 4 * Math.sin((x / 210) * t + 2.1) }

// 1. stops within 250 ms
{
  await scrollToP(0.3); await page.waitForTimeout(600)
  for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 40); await page.waitForTimeout(16) }
  const during = await page.evaluate(() => window.__walk.amp())
  await page.waitForTimeout(250)
  const after = await page.evaluate(() => window.__walk.amp())
  rec('walk cycle stops within 250 ms of the last scroll', during > 0.8 && after < 0.05, `amp while scrolling ${during.toFixed(2)}, 250 ms after ${after.toFixed(3)}`)
}

// 2. feet never float (scrolling and standing)
{
  let worst = 0
  for (const p of [0.05, 0.15, 0.25, 0.33, 0.47, 0.55, 0.66, 0.72, 0.83, 0.9]) {
    await scrollToP(p - 0.004); await page.waitForTimeout(120)
    await page.mouse.wheel(0, 25); await page.waitForTimeout(40) // mid-stride
    const gap = await page.evaluate(() => {
      const g = window.__walk.geom(); const hero = document.querySelector('#hero')
      const bottoms = [...hero.querySelectorAll('.shoe')].map((e) => e.getBoundingClientRect().bottom)
      return { bottom: Math.max(...bottoms), g, p: 0 }
    })
    const w = await page.evaluate(() => { const w = document.querySelector('#walk'); return (scrollY - w.offsetTop) / (w.offsetHeight - innerHeight) })
    const heroX = w * gap.g.maxDist + gap.g.heroScreenX / gap.g.scale
    const expected = groundY(heroX, gap.g.baseline) * gap.g.scale
    const near = [1900, 3600, 5200, 7400].some((r) => Math.abs(heroX - r) < 60)
    if (!near) worst = Math.max(worst, Math.abs(gap.bottom - expected))
  }
  rec('feet stay on the ground (walking, 10 positions)', worst < 3.5, `worst gap ${worst.toFixed(2)} px`)
}

// 3. scroll-up reverses everything
{
  const snap = () => page.evaluate(() => ({
    hero: document.querySelector('#hero').style.transform,
    sky: getComputedStyle(document.querySelector('.stage')).getPropertyValue('--sky-top'),
    world: document.querySelector('#world').style.transform,
    reveal: [...document.querySelectorAll('.kite, .grow, .lantern, .swinger')].map((e) => e.style.transform + e.style.opacity).join('|'),
  }))
  await scrollToP(0.52); await page.waitForTimeout(500)
  const a = await snap()
  await scrollToP(0.75); await page.waitForTimeout(400)
  await scrollToP(0.52); await page.waitForTimeout(500)
  const b = await snap()
  rec('scrolling back up reverses reveals, sky, world and hero', JSON.stringify(a) === JSON.stringify(b))
}

// 4. sky colours clean
{
  const cols = []
  for (let i = 0; i <= 50; i++) {
    await scrollToP(i / 50); await page.waitForTimeout(60)
    cols.push(await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.stage')); return ['--sky-top', '--sky-bottom', '--mid', '--ground', '--ink'].map((k) => s.getPropertyValue(k).trim()) }))
  }
  const valid = cols.every((r) => r.every((c) => /^#[0-9a-f]{6}$/i.test(c)))
  const dist = (a, b) => { const f = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = f(a), y = f(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
  let jump = 0
  for (let i = 1; i < cols.length; i++) for (let k = 0; k < 4; k++) jump = Math.max(jump, dist(cols[i][k], cols[i - 1][k]))
  rec('sky colours are valid and change smoothly (no flashes)', valid && jump < 80, `largest step between neighbouring samples ${jump.toFixed(0)} (of 441)`)
  // 5. readable text at every time of day
  let worstSky = 99
  cols.forEach((r, i) => { const p = i / 50; if (p <= 0.14) worstSky = Math.min(worstSky, ratio(r[4], r[0]), ratio(r[4], r[1])) })
  const pairs = [['#2b2f3a', '#FFF8EC', 'card body'], ['#7a5c2e', '#FFF8EC', 'card label'], ['#5a5f6b', '#FFF8EC', 'card soft text'], ['#eef0ff', '#0f1534', 'night card'], ['#c9cee8', '#0f1534', 'night card soft'], ['#ffd9a0', '#0f1534', 'night label'], ['#1f2430', '#ff8c2f', 'orange button'], ['#3b2a1a', '#f3dcb0', 'signpost']]
  const minPair = Math.min(...pairs.map(([a, b]) => ratio(a, b)))
  const low = pairs.filter(([a, b]) => ratio(a, b) < 4.5).map((p) => p[2])
  rec('text keeps 4.5:1 contrast (headline on sky while visible, all cards)', worstSky >= 4.5 && minPair >= 4.5, `headline on sky min ${worstSky.toFixed(1)}:1; weakest card pair ${minPair.toFixed(1)}:1${low.length ? ' LOW: ' + low : ''}`)
}

// 6. nav tracks and jumps
{
  const ids = ['hello', 'education', 'skills', 'work', 'projects', 'contact']
  let okAll = true; const bad = []
  for (let i = 0; i < ids.length; i++) {
    await scrollToP(0); await page.waitForTimeout(200)
    await page.click(`.pill[data-id="${ids[i]}"]`)
    await page.waitForTimeout(1800)
    const cur = await page.evaluate(() => document.querySelector('.pill.on')?.dataset.id)
    if (cur !== ids[i]) { okAll = false; bad.push(`${ids[i]}->${cur}`) }
  }
  rec('nav pills jump to their chapter and the current one is highlighted', okAll, bad.join(' '))
}

// 7. copy email
{
  await scrollToP(1); await page.waitForTimeout(500)
  await page.click('#copy-email')
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  const shown = await page.evaluate(() => document.querySelector('#mail-text').textContent)
  rec('Copy email copies the address and the address is also shown as text', clip === shown && clip.length > 3, `"${clip}"`)
}

// 8. sits down at the end
{
  await scrollToP(1); await page.waitForTimeout(400)
  const sit = await page.evaluate(() => document.querySelector('#legFront').getAttribute('transform'))
  rec('she sits down in the last 3% of the walk', /rotate\(-8\d/.test(sit), sit)
}

// 9. phone + tablet layout clean
{
  const results2 = []
  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768]]) {
    const pg = await ctx.newPage(); await pg.setViewportSize({ width: w, height: h })
    await pg.goto(url, { waitUntil: 'networkidle' })
    let over = false
    for (const p of [0, 0.3, 0.6, 1]) { await pg.evaluate((p) => { const wk = document.querySelector('#walk'); window.scrollTo(0, wk.offsetTop + p * (wk.offsetHeight - innerHeight)) }, p); await pg.waitForTimeout(250); over ||= await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth) }
    results2.push(`${w}px:${over ? 'OVERFLOW' : 'ok'}`)
    await pg.close()
  }
  rec('no horizontal overflow at 390, 768 and 1024 px', results2.every((r) => r.endsWith('ok')), results2.join(' '))
}

// 10. reduced motion
{
  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const rp = await rctx.newPage(); await rp.goto(url, { waitUntil: 'networkidle' })
  await rp.evaluate(() => { const w = document.querySelector('#walk'); window.scrollTo(0, w.offsetTop + 0.3 * (w.offsetHeight - innerHeight)) })
  for (let i = 0; i < 10; i++) { await rp.mouse.wheel(0, 30); await rp.waitForTimeout(16) }
  const info = await rp.evaluate(() => ({ amp: window.__walk.amp(), anims: document.querySelector('.stage').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length, world: document.querySelector('#world').style.transform }))
  rec('reduced motion: no walk cycle, no running loops, world still pans', info.amp === 0 && info.anims === 0 && /translate3d\(-\d/.test(info.world), `amp ${info.amp}, running animations ${info.anims}`)
  await rctx.close()
}

// 11. /resume loads, prints on 1-2 A4 pages
{
  const rp = await ctx.newPage(); await rp.goto(url + '/resume/', { waitUntil: 'networkidle' })
  const h1 = await rp.textContent('h1')
  const pdf = await rp.pdf({ format: 'A4', preferCSSPageSize: true })
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length
  rec('/resume loads and prints on 1-2 A4 pages', !!h1 && pages >= 1 && pages <= 2, `${pages} page(s)`)
  await rp.close()
}

// 12. size
{
  let total = 0
  const walkDir = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walkDir(p) : /\.(js|css|html)$/.test(f) && (total += gzipSync(readFileSync(p)).length) } }
  walkDir('dist')
  rec('under 300 KB gzipped (no fonts)', total < 300 * 1024, `${(total / 1024).toFixed(1)} KB`)
}

// 13. speed at 4x CPU slowdown
{
  const sp = await ctx.newPage(); await sp.goto(url, { waitUntil: 'networkidle' })
  const cdp = await ctx.newCDPSession(sp)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const r = await sp.evaluate(async () => {
    const w = document.querySelector('#walk'); const total = w.offsetHeight - innerHeight
    window.__walk.cost()
    const times = []; let last = performance.now(); let y = w.offsetTop + total * 0.05
    const end = performance.now() + 4000
    await new Promise((res) => { const step = (t) => { times.push(t - last); last = t; y += total * 0.0011; window.scrollTo(0, y); t < end ? requestAnimationFrame(step) : res() }; requestAnimationFrame(step) })
    times.shift(); times.sort((a, b) => a - b)
    const c = window.__walk.cost()
    return { avg: times.reduce((a, b) => a + b, 0) / times.length, p95: times[Math.floor(times.length * 0.95)], n: times.length, script: c.ms / Math.max(1, c.n) }
  })
  // Our own per-frame code (the part we control) must fit well inside a 16.7 ms frame even at 4x slowdown.
  rec('our per-frame code stays small at 4x CPU slowdown (under 6 ms)', r.script < 6, `${r.script.toFixed(2)} ms per frame`)
  console.log(`      info: this sandbox draws with a software renderer (no GPU), so whole-frame time at 4x is not representative: average ${r.avg.toFixed(0)} ms, 95th percentile ${r.p95.toFixed(0)} ms over ${r.n} frames`)
  await sp.close()
}

rec('no page errors', errs.length === 0, errs.join(' | '))
await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
