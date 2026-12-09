// Landing hero: try the eligibility check in five seconds, before signing up. Runs in the browser against
// a few SAMPLE programmes with example rules (clearly labelled; the real check runs on real openings after
// sign-up). Each result says why, in the same words the app uses.
import { useState } from 'react'
import { Link } from 'react-router-dom'

type Rule = { minCgpa: number; degrees: string[] | null; years: number[] }
type Programme = { name: string; org: string; rule: Rule }

const DEGREES = ['BBA', 'BSc Accounting and Finance', 'BS Economics', 'BS Computer Science', 'BE / BSc Engineering', 'Other']
const YEARS = [2025, 2026, 2027, 2028]
// Sample programmes with example rules (not real openings)
const SAMPLE: Programme[] = [
  { name: 'Management Trainee Programme', org: 'Sample FMCG Co.', rule: { minCgpa: 3.0, degrees: null, years: [2025, 2026] } },
  { name: 'Finance Graduate Scheme', org: 'Sample Bank', rule: { minCgpa: 3.2, degrees: ['BBA', 'BSc Accounting and Finance', 'BS Economics'], years: [2025, 2026] } },
  { name: 'Summer Internship', org: 'Sample Telecom', rule: { minCgpa: 2.8, degrees: null, years: [2027, 2028] } },
  { name: 'Technology Graduate Programme', org: 'Sample Tech', rule: { minCgpa: 3.0, degrees: ['BS Computer Science', 'BE / BSc Engineering'], years: [2025, 2026] } },
]

function check(p: Programme, cgpa: number, degree: string, year: number): { ok: boolean; why: string } {
  const misses: string[] = []
  if (cgpa < p.rule.minCgpa) misses.push(`needs a CGPA of ${p.rule.minCgpa.toFixed(1)}, you have ${cgpa.toFixed(2)}`)
  if (p.rule.degrees && !p.rule.degrees.includes(degree)) misses.push(`open to ${p.rule.degrees.join(', ')}`)
  if (!p.rule.years.includes(year)) misses.push(`for students graduating in ${p.rule.years.join(' or ')}`)
  const why = misses.join('; ')
  return misses.length ? { ok: false, why: why.charAt(0).toUpperCase() + why.slice(1) + '.' } : { ok: true, why: 'You meet the CGPA, degree and graduation year.' }
}

export default function EligibilityCheck() {
  const [cgpa, setCgpa] = useState('3.1')
  const [degree, setDegree] = useState('BBA')
  const [year, setYear] = useState(2026)
  const n = Number(cgpa)
  const valid = Number.isFinite(n) && n >= 0 && n <= 4
  const results = valid ? SAMPLE.map((p) => ({ p, ...check(p, n, degree, year) })) : []
  const count = results.filter((r) => r.ok).length
  return (
    <div className="elig card hand" aria-labelledby="elig-h">
      <h2 id="elig-h" className="elig-title">Try it: which of these could you apply to?</h2>
      <div className="elig-inputs">
        <label className="field"><span className="label">CGPA</span>
          <input className="inp" inputMode="decimal" value={cgpa} onChange={(e) => setCgpa(e.target.value)} aria-invalid={!valid} />
        </label>
        <label className="field"><span className="label">Degree</span>
          <select className="inp" value={degree} onChange={(e) => setDegree(e.target.value)}>{DEGREES.map((d) => <option key={d}>{d}</option>)}</select>
        </label>
        <label className="field"><span className="label">Graduating</span>
          <select className="inp" value={year} onChange={(e) => setYear(Number(e.target.value))}>{YEARS.map((y) => <option key={y} value={y}>{y}</option>)}</select>
        </label>
      </div>
      {!valid ? <p className="small" role="alert">Enter a CGPA between 0 and 4.</p> : (
        <>
          <p className="elig-count" aria-live="polite"><b className="num">{count}</b> of {SAMPLE.length} sample programmes</p>
          <ul className="elig-list">
            {results.map(({ p, ok, why }) => (
              <li key={p.name} className={ok ? 'yes' : 'no'}>
                <span className="elig-mark" aria-hidden="true">{ok ? '✓' : '✕'}</span>
                <span><b>{p.name}</b>, {p.org}<span className="sr-only">{ok ? ': you qualify.' : ': not yet.'}</span><span className="elig-why">{why}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="elig-foot small">Sample programmes with example rules. <Link to="/signup">Sign up</Link> to check real openings.</p>
    </div>
  )
}
