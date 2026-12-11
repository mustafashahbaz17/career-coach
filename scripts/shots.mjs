// Screenshots of the walk at p = 0, .2, .4, .6, .8, 1 on desktop and phone: shots/<width>-<p>.png
// Usage: node scripts/shots.mjs [url]   (default http://localhost:5173/)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const url = process.argv[2] || 'http://localhost:5173/'
const exe = process.env.CHROME_PATH || undefined // the sandbox can't download Playwright's browser; point at a local Chrome
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ executablePath: exe })
const errors = []
for (const [width, height] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', (e) => errors.push(`${width}: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`${width}: ${m.text()}`))
  await page.goto(url, { waitUntil: 'networkidle' })
  for (const p of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    await page.evaluate((p) => {
      const walk = document.querySelector('#walk')
      window.scrollTo(0, walk.offsetTop + p * (walk.offsetHeight - innerHeight))
    }, p)
    await page.waitForTimeout(500)
    await page.screenshot({ path: `shots/${width}-${p}.png` })
  }
  await page.close()
}
await browser.close()
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors')
