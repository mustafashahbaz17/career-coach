// The plain résumé page: one column, real text in reading order, printable on A4. Reads the same content.json as the walk.
import content from './content.json'
import './resume.css'

const clean = (s: string) => s.replace(/^TODO\s*/, '')
const isTodo = (s: string) => s.startsWith('TODO')
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const links = content.links.map((l) => (isTodo(l.url) ? esc(l.label) : `<a href="${esc(l.url)}">${esc(l.label)}</a>`)).join(' · ')
document.getElementById('cv')!.innerHTML = `
  <header>
    <h1>${esc(content.name)}</h1>
    <p class="role">${esc(clean(content.role))} · ${esc(content.city)}</p>
    <p>${esc(clean(content.email))}${links ? ' · ' + links : ''}</p>
    <p class="pitch">${esc(clean(content.pitch))}</p>
  </header>
  <section><h2>Education</h2>${content.education.map((e) => `<div class="item"><div class="row"><strong>${esc(clean(e.school))}</strong><span>${esc(clean(e.years))}</span></div><p>${esc(clean(e.degree))}. ${esc(clean(e.focus))}</p></div>`).join('')}</section>
  <section><h2>Work</h2>${content.work.map((w) => `<div class="item"><div class="row"><strong>${esc(clean(w.role))}, ${esc(clean(w.company))}</strong><span>${esc(clean(w.years))}</span></div><p>${esc(clean(w.line))}</p></div>`).join('')}</section>
  <section><h2>Projects</h2>${content.projects.map((p) => `<div class="item"><div class="row"><strong>${esc(p.title)}</strong>${isTodo(p.url) ? '' : `<a href="${esc(p.url)}">${esc(p.url.replace(/^https?:\/\//, ''))}</a>`}</div><p>${esc(p.line)}</p></div>`).join('')}</section>
  <section><h2>Skills</h2><ul class="skills">${content.skills.map((s) => `<li>${esc(clean(s.name))} <span class="lvl">${s.level} of 5</span></li>`).join('')}</ul></section>
  <footer><p>${esc(content.contact.headline)} ${esc(clean(content.contact.line))}</p></footer>`
document.getElementById('print')!.addEventListener('click', () => window.print())
