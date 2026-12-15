// /negotiate — Negotiation help (Premium): drafts a polite email asking for a better offer, plus talking points.
//  - The student fills in the offer, what they'd like, and (optionally) a competing offer and context.
//  - n8n `negotiation-draft` (PROPOSED, docs/proposed_contracts.md §5) replies with subject, email,
//    talking points and cautions. Nothing about the offer is stored (only the ai_runs row).
//  - The draft is editable here; Copy / Open in email app. The student sends it themselves.
// Also shows sourced entry/junior salary figures (components/SalaryBenchmarks).
// Reads: applications (to prefill), salary_benchmarks_entry. Writes: nothing. Webhooks: negotiation-draft.
import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import PremiumGate from '../../components/PremiumGate'
import { useAllowance, allowanceText } from '../../lib/useAllowance'
import SalaryBenchmarks from '../../components/SalaryBenchmarks'
import TipsSlideshow, { type Tip } from '../../components/TipsSlideshow'
import BaraPeek from '../../components/mascot/BaraPeek'
import { useUnsavedWork } from '../../lib/unsavedWork'

const NEG_TIPS: Tip[] = [
  { art: 'figure', title: 'Ask once, with one number', text: 'Name one clear figure and give a reason for it. A range invites them to pick the low end.' },
  { art: 'offer', title: 'Only mention a real offer', text: 'Bring up a competing offer only if it exists. Employers can ask to see it.' },
  { art: 'lock', title: 'Nothing here is saved', text: 'Your offer and the draft are not stored. Copy what you want to keep.' },
]

type Reply = { subject: string; email: string; talking_points: string[]; cautions?: string[] }
type App = { id: string; title: string; organisation: string; status: string }
const BAD_INPUT = 'Something in the form isn’t right. Please check the role, company and salary and try again.'
const EMPTY = { role: '', org: '', salary: '', benefits: '', joining: '', askSalary: '', askOther: '', competing: '', context: '' }

export default function Negotiate() {
  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>Negotiation help</h1>
          <p className="muted">Got an offer? Draft a polite, confident email asking for a better package, with points to make on a call.</p>
        </div>
        <BaraPeek pose="offer" />
      </div>
      <PremiumGate what="Negotiation help" points={[
        'A ready-to-edit email to HR, in a warm or direct tone',
        'Talking points if they call you instead',
        'Warnings about what not to say',
      ]}>
        <SalaryBenchmarks />
        <Drafter />
      </PremiumGate>
    </div>
  )
}

function Drafter() {
  const { session } = useAuth()
  const allowance = useAllowance('negotiation-draft')
  const [apps, setApps] = useState<App[]>([])
  const [f, setF] = useState(EMPTY)
  const [tone, setTone] = useState<'warm' | 'direct'>('warm')
  const [errors, setErrors] = useState<Partial<Record<keyof typeof EMPTY, string>>>({})
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [draft, setDraft] = useState<Reply | null>(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [copied, setCopied] = useState(false)
  const [kept, setKept] = useState(false) // the drafted email has been copied, so nothing is lost by leaving

  useEffect(() => {
    if (!supabase || !session) return
    void supabase.from('applications').select('id, title, organisation, status').in('status', ['offer', 'interview']).order('updated_at', { ascending: false })
      .then(({ data, error }) => { if (error) console.error('Loading offers failed', error); else setApps((data ?? []) as App[]) })
  }, [session])

  const set = (k: keyof typeof EMPTY, v: string) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })) }
  const money = (s: string) => { const n = Number(s.replace(/[,\s]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n) : null }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    const errs: typeof errors = {}
    if (!f.role.trim()) errs.role = 'Add the role.'
    if (!f.org.trim()) errs.org = 'Add the company.'
    if (!money(f.salary)) errs.salary = 'Add the monthly salary offered, in PKR.'
    if (f.askSalary.trim() && !money(f.askSalary)) errs.askSalary = 'Use a number, e.g. 170000.'
    if (f.askSalary.trim() && money(f.askSalary)! <= money(f.salary)!) errs.askSalary = 'This should be more than the offer.'
    if (!f.askSalary.trim() && !f.askOther.trim()) errs.askOther = 'Say what you’d like: a higher salary, or something else.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true); setFailure(null)
    const r = await callWorkflow<Reply>('negotiation-draft', {
      role_title: f.role.trim(), organisation: f.org.trim(),
      offer: { monthly_salary_pkr: money(f.salary), benefits: f.benefits.trim() || null, joining_date: f.joining || null },
      ask: { monthly_salary_pkr: f.askSalary.trim() ? money(f.askSalary) : null, other: f.askOther.trim() || null },
      competing_offer: f.competing.trim() || null, context: f.context.trim() || null, tone,
    })
    setBusy(false)
    allowance.refresh()
    if (!r.ok) { setFailure(r.code === 'bad_input' ? { ...r, message: BAD_INPUT, retryable: false } : r); return }
    setKept(false); setDraft(r.data); setSubject(r.data.subject); setBody(r.data.email)
  }

  async function copy() {
    try { await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`); setCopied(true); setKept(true); setTimeout(() => setCopied(false), 2000) } catch { /* clipboard blocked */ }
  }

  useUnsavedWork(draft ? !kept : Object.values(f).some((v) => String(v).trim() !== ''), draft ? 'Your drafted email isn’t copied yet.' : 'You’ve started filling in this form.')
  const allow = allowanceText(allowance, 'drafts')
  const field = (k: keyof typeof EMPTY, label: string, props: Record<string, unknown> = {}) => (
    <label className="field"><span className="label">{label}</span>
      <input className="inp" value={f[k]} onChange={(e) => set(k, e.target.value)} aria-invalid={errors[k] ? 'true' : undefined} {...props} />
      {errors[k] && <span className="small" style={{ color: 'var(--coral-d)' }}>{errors[k]}</span>}
    </label>
  )

  return (
    <div className="tool-grid">
      <div className="stack-m">
        <form className="card stack-m" onSubmit={submit} noValidate>
          <h3 style={{ margin: 0 }}>Your offer</h3>
          {apps.length > 0 && (
            <label className="field"><span className="label">Fill in from your tracker</span>
              <select className="inp" defaultValue="" onChange={(e) => { const a = apps.find((x) => x.id === e.target.value); if (a) { set('role', a.title); set('org', a.organisation) } }}>
                <option value="">Choose an offer or interview…</option>
                {apps.map((a) => <option key={a.id} value={a.id}>{a.title} at {a.organisation}</option>)}
              </select>
            </label>
          )}
          <div className="tracker-form-grid">
            {field('role', 'Role *', { placeholder: 'e.g. Management Trainee' })}
            {field('org', 'Company *', { placeholder: 'e.g. Sample Co' })}
            {field('salary', 'Monthly salary offered (PKR) *', { inputMode: 'numeric', placeholder: 'e.g. 150000' })}
            {field('joining', 'Joining date', { type: 'date' })}
          </div>
          {field('benefits', 'Benefits offered', { placeholder: 'e.g. medical, fuel, bonus' })}
          <h3 style={{ margin: '6px 0 0' }}>What you’d like</h3>
          <div className="tracker-form-grid">
            {field('askSalary', 'Monthly salary you’d like (PKR)', { inputMode: 'numeric', placeholder: 'e.g. 170000' })}
            {field('askOther', 'Anything else', { placeholder: 'e.g. join 2 weeks later' })}
          </div>
          {field('competing', 'Competing offer (optional, only if real)', { placeholder: 'e.g. PKR 165,000 from another company' })}
          <label className="field"><span className="label">Anything we should know (optional)</span>
            <textarea className="inp" rows={3} value={f.context} onChange={(e) => set('context', e.target.value.slice(0, 1500))} placeholder="e.g. relocating from Lahore to Karachi" />
          </label>
          <fieldset className="field iv-choice"><legend className="label">Tone</legend>
            <div className="seg">
              <button type="button" className={tone === 'warm' ? 'on' : ''} aria-pressed={tone === 'warm'} onClick={() => setTone('warm')}>Warm</button>
              <button type="button" className={tone === 'direct' ? 'on' : ''} aria-pressed={tone === 'direct'} onClick={() => setTone('direct')}>Direct</button>
            </div>
          </fieldset>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="submit" className="btn pri" disabled={busy || allowance.left === 0}>{busy ? <><span className="spinner" /> Drafting…</> : draft ? 'Draft again' : 'Draft my email'}</button>
            {allow && <span className="small muted">{allow}</span>}
          </div>
          {failure && <ErrorNotice failure={failure} onRetry={() => void submit()} retrying={busy} onDismiss={() => setFailure(null)} />}
        </form>

        {draft && (
          <section className="card stack-m" aria-labelledby="draft-h">
            <h3 id="draft-h" style={{ margin: 0 }}>Your draft</h3>
            <label className="field"><span className="label">Subject</span><input className="inp" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
            <label className="field"><span className="label">Email (edit it so it sounds like you)</span><textarea className="inp" rows={12} value={body} onChange={(e) => setBody(e.target.value)} /></label>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn pri sm" onClick={() => void copy()}>{copied ? 'Copied ✓' : 'Copy email'}</button>
              <a className="btn sm" href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>Open in email app</a>
            </div>
            {draft.talking_points?.length > 0 && (
              <div className="stack-s"><b>If they call you instead</b><ul className="small tool-steps">{draft.talking_points.map((t) => <li key={t}>{t}</li>)}</ul></div>
            )}
            {draft.cautions && draft.cautions.length > 0 && (
              <div className="neg-caution stack-s"><b className="small">Be careful</b><ul className="small tool-steps">{draft.cautions.map((t) => <li key={t}>{t}</li>)}</ul></div>
            )}
          </section>
        )}
      </div>
      <aside className="tool-side stack-m">
        <TipsSlideshow tips={NEG_TIPS} label="Negotiation tips" />
        <span className="small muted">This is a draft to help you, not financial or legal advice.</span>
      </aside>
    </div>
  )
}
