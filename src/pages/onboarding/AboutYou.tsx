// Onboarding step 1: "About you".
//  - Two optional imports at the top, side by side. Both pre-fill ONLY empty fields and tag them with where they
//    came from ("from LinkedIn" / "from your CV"). The form always works without them.
//      · LinkedIn: calls the n8n webhook `linkedin-import` (90 s timeout) with the profile link.
//      · CV (PDF): reads the text in the browser (src/lib/pdfText.ts, the file is never uploaded), saves it as the
//        student's "Base CV" in `cv_versions`, then calls the n8n webhook `cv-import` with { cv_text }.
//        The reply has the same `mapped` shape as `linkedin-import`.
//  - The form saves to the student's own `profiles` row on Continue, and moves them on to the quiz
//    (`onboarding_step = 'quiz'`). A refresh keeps everything because the form is filled from `profiles`.
//  - LinkedIn's other sections (`extra`: honours, courses, certifications, projects, publications, volunteering)
//    show in a collapsed "More from your LinkedIn" block; only sections with content appear. Ticked ones are added
//    to the end of the Base CV when the student presses Continue. Nothing else stores them.
// Reads: profiles (own row), cv_versions (own). Writes: profiles (own row), cv_versions (own). Webhooks: linkedin-import, cv-import.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { callWorkflow, messageFor, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import { pdfToText, MAX_BYTES } from '../../lib/pdfText'
import ErrorNotice from '../../components/ErrorNotice'
import {
  CITIES, DEGREES, GENDERS, LANGUAGES, LINKEDIN_RE, MAX_SKILLS, NATIONALITIES, STUDY_YEARS, UNIVERSITIES,
  applyImport, formFromProfile, profileUpdate, validate,
  type AboutForm, type Errors, type ExperienceRow, type FieldKey, type Mapped,
} from './aboutYouData'

type Source = 'LinkedIn' | 'your CV'

// CV import messages (the contract's import_failed wording is about LinkedIn, so the CV option has its own)
const PDF_PROBLEM = {
  not_pdf: 'Please choose a PDF file.',
  too_big: `That file is over ${MAX_BYTES / 1024 / 1024} MB. Please choose a smaller PDF.`,
  no_text: "We couldn't read any text from that PDF (it may be a scanned image). Please fill in the form below.",
} as const
const CV_UNREADABLE = "We couldn't find your details in that CV. Please fill in the form below."
const CV_IMPORT_FAILED = "CV import isn't working right now. You can try again or fill in the form below."

const SAVE_FAILED = { code: 'save_failed', message: 'Something went wrong saving that. Please try again.', retryable: true }

export default function AboutYou({ editing, onSaved }: { editing: boolean; onSaved: () => void }) {
  const { session, profile, refreshProfile } = useAuth()
  const [form, setForm] = useState<AboutForm>(() => {
    const f = formFromProfile(profile)
    if (!f.full_name) f.full_name = (session?.user.user_metadata?.full_name as string | undefined) || ''
    return f
  })
  const [errors, setErrors] = useState<Errors>({})
  // Which fields an import filled in, and from where (shown as a small tag until the student edits the field)
  const [filledFrom, setFilledFrom] = useState<Map<FieldKey, Source>>(new Map())
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)

  // LinkedIn import state
  const [liError, setLiError] = useState('')
  const [importing, setImporting] = useState(false)
  const [importFailure, setImportFailure] = useState<WorkflowFailure | null>(null)
  const [importDone, setImportDone] = useState('')
  // The other LinkedIn sections (honours, courses, ...): shown collapsed; ticked ones are added to the Base CV on Continue
  const [liExtra, setLiExtra] = useState<LinkedInExtra | null>(null)
  const [keepExtra, setKeepExtra] = useState<Set<ExtraKey>>(new Set())

  // CV import state
  const [cvText, setCvText] = useState('') // kept so "Try again" doesn't need the file again
  const [cvName, setCvName] = useState('')
  const [cvBusy, setCvBusy] = useState<'' | 'reading' | 'importing'>('')
  const [cvError, setCvError] = useState('')
  const [cvFailure, setCvFailure] = useState<WorkflowFailure | null>(null)
  const [cvDone, setCvDone] = useState('')
  const [dragging, setDragging] = useState(false)
  const busy = importing || cvBusy !== ''

  function markFilled(keys: FieldKey[], from: Source) {
    setFilledFrom((m) => { const n = new Map(m); keys.forEach((k) => n.set(k, from)); return n })
  }

  function set<K extends FieldKey>(key: K, value: AboutForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
    if (filledFrom.has(key)) setFilledFrom((m) => { const n = new Map(m); n.delete(key); return n })
  }

  async function runImport() {
    setLiError('')
    setImportFailure(null)
    setImportDone('')
    const url = form.linkedin_url.trim().split(/[?#]/)[0] // share links end in ?utm_source=...; drop it before checking and sending
    if (!LINKEDIN_RE.test(url)) {
      setLiError(messageFor('bad_url'))
      return
    }
    setImporting(true)
    const r = await callWorkflow<{ mapped: Mapped; extra?: LinkedInExtra }>('linkedin-import', { linkedin_url: url }, { timeoutMs: 90000 })
    setImporting(false)
    // Keep the link on their profile whatever happened (best effort).
    // (.then() is what actually sends a Supabase query; without it this update never ran.)
    if (supabase && session) void supabase.from('profiles').update({ linkedin_url: url }).eq('id', session.user.id)
      .then(({ error }) => { if (error) console.error('Saving the LinkedIn link failed', error) })

    if (r.ok) {
      const { form: next, filled } = applyImport(form, r.data.mapped || {})
      setForm(next)
      markFilled(filled, 'LinkedIn')
      setLiExtra(r.data.extra || null)
      setKeepExtra(new Set())
      setImportDone(filled.length ? `We filled in ${filled.length} field${filled.length === 1 ? '' : 's'} from LinkedIn. Check them below.` : 'We read your profile, but your form already had those details, so nothing was changed.')
      return
    }
    // The import prompt's rules: bad_url / profile_empty / limit messages as-is, anything else = "isn't working right now".
    if (['bad_url', 'profile_empty', 'limit_reached', 'not_signed_in'].includes(r.code)) setImportFailure(r)
    else setImportFailure({ ...r, code: 'import_failed', message: messageFor('import_failed'), retryable: true })
  }

  async function onCvFile(file: File | undefined) {
    if (!file || busy) return
    setCvError('')
    setCvFailure(null)
    setCvDone('')
    setCvName(file.name)
    setCvBusy('reading')
    const r = await pdfToText(file)
    if (!r.ok) {
      setCvBusy('')
      setCvText('')
      setCvError(PDF_PROBLEM[r.reason])
      return
    }
    setCvText(r.text)
    void saveBaseCv(r.text)
    await runCvImport(r.text)
  }

  async function runCvImport(text = cvText) {
    if (!text) return
    setCvFailure(null)
    setCvDone('')
    setCvBusy('importing')
    const r = await callWorkflow<{ mapped: Mapped }>('cv-import', { cv_text: text })
    setCvBusy('')
    if (r.ok) {
      const { form: next, filled } = applyImport(form, r.data.mapped || {})
      setForm(next)
      markFilled(filled, 'your CV')
      setCvDone(filled.length ? `We filled in ${filled.length} field${filled.length === 1 ? '' : 's'} from your CV. Check them below.` : 'We read your CV, but your form already had those details, so nothing was changed.')
      return
    }
    if (r.code === 'limit_reached' || r.code === 'not_signed_in') setCvFailure(r)
    else if (r.code === 'bad_input') setCvFailure({ ...r, message: CV_UNREADABLE, retryable: false })
    else setCvFailure({ ...r, code: 'import_failed', message: CV_IMPORT_FAILED, retryable: true })
  }

  // Keep the CV text on the student's account as their "Base CV" (one row; uploading again replaces it).
  // Best effort: the form works even if this fails.
  async function saveBaseCv(text: string) {
    if (!supabase || !session) return
    const { data, error } = await supabase.from('cv_versions').select('id')
      .eq('label', 'Base CV').is('application_id', null).order('created_at', { ascending: false }).limit(1)
    if (error) { console.error('Reading Base CV failed', error); return }
    const res = data?.length
      ? await supabase.from('cv_versions').update({ content_text: text }).eq('id', data[0].id)
      : await supabase.from('cv_versions').insert({ label: 'Base CV', content_text: text })
    if (res.error) console.error('Saving Base CV failed', res.error)
  }

  // Adds the ticked LinkedIn sections to the end of the Base CV (one row in cv_versions; created if there isn't one).
  // A previous LinkedIn block is replaced, so pressing Continue twice doesn't add it twice. Best effort, like saveBaseCv.
  async function addExtraToBaseCv(extra: LinkedInExtra, keys: Set<ExtraKey>) {
    if (!supabase || !session) return
    const block = extraToText(extra, keys)
    if (!block) return
    const { data, error } = await supabase.from('cv_versions').select('id, content_text')
      .eq('label', 'Base CV').is('application_id', null).order('created_at', { ascending: false }).limit(1)
    if (error) { console.error('Reading Base CV failed', error); return }
    const current = String(data?.[0]?.content_text || '')
    const kept = current.includes(EXTRA_MARK) ? current.slice(0, current.indexOf(EXTRA_MARK)).trimEnd() : current.trimEnd()
    const text = (kept ? kept + '\n\n' : '') + block
    const res = data?.length
      ? await supabase.from('cv_versions').update({ content_text: text }).eq('id', data[0].id)
      : await supabase.from('cv_versions').insert({ label: 'Base CV', content_text: text })
    if (res.error) console.error('Adding LinkedIn sections to the Base CV failed', res.error)
  }

  async function onContinue() {
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) {
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    if (!supabase || !session) return
    setSaving(true)
    setSaveFailed(false)
    const next = profile?.onboarding_step === 'done' ? 'done' : 'quiz' // editing later never sends them back to the quiz
    const { error } = await supabase.from('profiles').update({ ...profileUpdate(form), onboarding_step: next }).eq('id', session.user.id)
    if (error) {
      console.error('Saving profile failed', error)
      setSaving(false)
      setSaveFailed(true)
      return
    }
    if (liExtra && keepExtra.size) await addExtraToBaseCv(liExtra, keepExtra)
    await refreshProfile()
    setSaving(false)
    window.scrollTo(0, 0)
    onSaved()
  }

  const errCount = Object.values(errors).filter(Boolean).length

  return (
    <div className="stack-l" ref={topRef}>
      {/* 1a. Optional imports: LinkedIn or a CV (also shown when editing later, so a failed import can be retried) */}
      <section className="card tint stack-m">
        <div>
          <h3>Fill this in faster <span className="muted small" style={{ fontWeight: 600 }}>(optional)</span></h3>
          <p className="small muted">Import from LinkedIn or your CV and we fill in what we can. You check everything before saving.</p>
        </div>

        <div className="import-split">
          {/* LinkedIn */}
          <div className="stack-m">
            <label className="field">
              <span className="label">Your LinkedIn profile link</span>
              <input
                className="inp" type="url" inputMode="url" autoComplete="url"
                placeholder="https://www.linkedin.com/in/your-name"
                value={form.linkedin_url}
                onChange={(e) => { set('linkedin_url', e.target.value); setLiError('') }}
                aria-invalid={liError ? 'true' : undefined}
                disabled={busy}
              />
              {liError && <span className="small" style={{ color: 'var(--coral-d)' }}>{liError}</span>}
            </label>
            <div>
              <button type="button" className="btn pri" onClick={runImport} disabled={busy || !form.linkedin_url.trim()}>
                {importing ? <><span className="spinner" /> Importing…</> : 'Import from LinkedIn'}
              </button>
            </div>
          </div>

          <div className="import-or" aria-hidden="true"><span>or</span></div>

          {/* CV */}
          <div className="stack-m">
            <div className="field">
              <span className="label" id="cv-label">Your CV (PDF, up to {MAX_BYTES / 1024 / 1024} MB)</span>
              <label
                className={`cv-drop${dragging ? ' drag' : ''}${busy ? ' off' : ''}`}
                onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); void onCvFile(e.dataTransfer.files?.[0]) }}
              >
                <input
                  type="file" accept="application/pdf,.pdf" className="sr-only" aria-labelledby="cv-label"
                  disabled={busy}
                  onChange={(e) => { void onCvFile(e.target.files?.[0]); e.target.value = '' }}
                />
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M12 17v-6" /><path d="m9.5 13.5 2.5-2.5 2.5 2.5" />
                </svg>
                <span>
                  {cvBusy === 'reading' ? <><span className="spinner" /> Reading your PDF…</>
                    : cvBusy === 'importing' ? <><span className="spinner" /> Importing…</>
                    : cvName ? <><b>{cvName}</b><span className="small muted"> · choose another</span></>
                    : <><b>Upload your CV</b><span className="small muted"> or drag a PDF here</span></>}
                </span>
              </label>
              {cvError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{cvError}</span>}
            </div>
            <p className="small muted" style={{ margin: 0 }}>We read the text in your browser and keep it on your account as your Base CV for the CV studio. Uploading again replaces it.</p>
          </div>
        </div>

        <span className="small muted">Or skip this and fill in the form below.</span>

        {importing && <div className="okbox row small" role="status"><span className="spinner" />Reading your public profile, this can take up to a minute...</div>}
        {cvBusy === 'importing' && <div className="okbox row small" role="status"><span className="spinner" />Reading your CV, this can take up to a minute...</div>}
        {importDone && <div className="okbox small" role="status">{importDone}</div>}
        {cvDone && <div className="okbox small" role="status">{cvDone}</div>}
        {importFailure && <ErrorNotice failure={importFailure} onRetry={runImport} retrying={importing} onDismiss={() => setImportFailure(null)} />}
        {liExtra && <LinkedInExtras extra={liExtra} keep={keepExtra} setKeep={setKeepExtra} />}
        {cvFailure && <ErrorNotice failure={cvFailure} onRetry={() => void runCvImport()} retrying={cvBusy !== ''} onDismiss={() => setCvFailure(null)} />}
      </section>

      {/* 1b. The form */}
      <section className="card stack-l">
        {errCount > 0 && (
          <div className="err" role="alert"><b>Please fix the {errCount === 1 ? 'highlighted field' : `${errCount} highlighted fields`} below.</b></div>
        )}

        <Group title="You">
          <div className="grid g2">
            <Field label="Full name" required error={errors.full_name} src={filledFrom.get('full_name')}>
              <input className="inp" autoComplete="name" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} aria-invalid={errors.full_name ? 'true' : undefined} />
            </Field>
            <Field label="City" required error={errors.city} src={filledFrom.get('city')}>
              <select className="inp" value={form.city} onChange={(e) => set('city', e.target.value)} aria-invalid={errors.city ? 'true' : undefined}>
                <option value="">Choose…</option>
                {CITIES.map((c) => <option key={c}>{c}</option>)}
                <option value="Other">Other</option>
              </select>
            </Field>
            {form.city === 'Other' && (
              <Field label="Your city" required error={errors.cityOther}>
                <input className="inp" value={form.cityOther} onChange={(e) => set('cityOther', e.target.value)} aria-invalid={errors.cityOther ? 'true' : undefined} />
              </Field>
            )}
            <Field label="Year of birth" error={errors.birth_year} hint="Optional">
              <input className="inp" inputMode="numeric" placeholder="e.g. 2003" value={form.birth_year} onChange={(e) => set('birth_year', e.target.value.replace(/\D/g, '').slice(0, 4))} aria-invalid={errors.birth_year ? 'true' : undefined} />
            </Field>
          </div>
        </Group>

        <Group title="Education">
          <div className="grid g2">
            <Field label="University" required error={errors.university} src={filledFrom.get('university')} wide hint="Start typing to search, or type your own">
              <input className="inp" list="universities" value={form.university} onChange={(e) => set('university', e.target.value)} aria-invalid={errors.university ? 'true' : undefined} />
              <datalist id="universities">{UNIVERSITIES.map((u) => <option key={u} value={u} />)}</datalist>
            </Field>
            <Field label="Degree" required error={errors.degree} src={filledFrom.get('degree')}>
              <select className="inp" value={form.degree} onChange={(e) => set('degree', e.target.value)} aria-invalid={errors.degree ? 'true' : undefined}>
                <option value="">Choose…</option>
                {DEGREES.map((d) => <option key={d}>{d}</option>)}
                <option value="Other">Other</option>
              </select>
            </Field>
            {form.degree === 'Other' && (
              <Field label="Your degree" required error={errors.degreeOther}>
                <input className="inp" value={form.degreeOther} onChange={(e) => set('degreeOther', e.target.value)} aria-invalid={errors.degreeOther ? 'true' : undefined} />
              </Field>
            )}
            <Field label="Major / field of study" required error={errors.major} src={filledFrom.get('major')}>
              <input className="inp" placeholder="e.g. Accounting and Finance" value={form.major} onChange={(e) => set('major', e.target.value)} aria-invalid={errors.major ? 'true' : undefined} />
            </Field>
            <Field label="Current year" required error={errors.study_year}>
              <select className="inp" value={form.study_year} onChange={(e) => set('study_year', e.target.value)} aria-invalid={errors.study_year ? 'true' : undefined}>
                <option value="">Choose…</option>
                {STUDY_YEARS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Expected graduation year" required error={errors.grad_year} src={filledFrom.get('grad_year')}>
              <input className="inp" inputMode="numeric" placeholder="e.g. 2027" value={form.grad_year} onChange={(e) => set('grad_year', e.target.value.replace(/\D/g, '').slice(0, 4))} aria-invalid={errors.grad_year ? 'true' : undefined} />
            </Field>
            <Field label="CGPA" error={errors.cgpa} hint="Optional, e.g. 3.25">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="inp grow" inputMode="decimal" placeholder="3.25" value={form.cgpa} onChange={(e) => set('cgpa', e.target.value.replace(/[^\d.]/g, '').slice(0, 4))} aria-invalid={errors.cgpa ? 'true' : undefined} aria-label="CGPA" />
                <span className="small muted">out of</span>
                <select className="inp" style={{ width: 'auto' }} value={form.cgpa_scale} onChange={(e) => { set('cgpa_scale', e.target.value as '4.0' | '5.0'); setErrors((x) => ({ ...x, cgpa: undefined })) }} aria-label="CGPA scale">
                  <option>4.0</option>
                  <option>5.0</option>
                </select>
              </div>
            </Field>
          </div>
        </Group>

        <Group title="Skills and experience">
          <Field label={`Skills (up to ${MAX_SKILLS})`} error={errors.skills} src={filledFrom.get('skills')} wide group hint="Type a skill and press Enter or comma">
            <TagInput values={form.skills} onChange={(v) => set('skills', v)} max={MAX_SKILLS} />
          </Field>
          <Field label="Languages" src={filledFrom.get('languages')} wide group>
            <div className="row" style={{ gap: 8 }}>
              {LANGUAGES.map((l) => {
                const on = form.languages.includes(l)
                return (
                  <button key={l} type="button" className="chip" aria-pressed={on} onClick={() => set('languages', on ? form.languages.filter((x) => x !== l) : [...form.languages, l])}>
                    {on ? '✓ ' : ''}{l}
                  </button>
                )
              })}
            </div>
          </Field>
          <Field label="Experience" src={filledFrom.get('experience')} wide group hint="Internships, part-time jobs and society roles all count.">
            <ExperienceList rows={form.experience} onChange={(rows) => set('experience', rows)} />
          </Field>
        </Group>

        <details className="card flat" style={{ padding: '4px 16px' }} open={Boolean(form.gender || form.nationality)}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, padding: '12px 0', minHeight: 44 }}>Optional, used only to check eligibility</summary>
          <p className="note small" style={{ marginTop: 0 }}>
            Some programmes and scholarships are limited to women or to Pakistani nationals. We use these only to check rules like that, never to decide what careers to suggest. You can skip them.
          </p>
          <div className="grid g2" style={{ margin: '12px 0 14px' }}>
            <Field label="Gender">
              <select className="inp" value={form.gender} onChange={(e) => set('gender', e.target.value)}>
                <option value="">Skip</option>
                {GENDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Nationality">
              <select className="inp" value={form.nationality} onChange={(e) => set('nationality', e.target.value)}>
                <option value="">Skip</option>
                {NATIONALITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
          </div>
        </details>

        {saveFailed && <ErrorNotice failure={SAVE_FAILED} onRetry={onContinue} retrying={saving} />}

        <div className="row between">
          <span className="small muted"><span style={{ color: 'var(--coral-d)' }}>*</span> Required</span>
          <button type="button" className="btn pri" onClick={onContinue} disabled={saving || importing}>
            {saving ? <><span className="spinner" /> Saving…</> : editing ? 'Save changes' : 'Continue to the quiz'}
          </button>
        </div>
      </section>
    </div>
  )
}

// --- small building blocks ---

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset style={{ border: 0, padding: 0, marginInline: 0, marginBottom: 0, minWidth: 0 }} className="stack-m">
      <legend style={{ padding: 0, marginBottom: 12 }}><h3>{title}</h3></legend>
      {children}
    </fieldset>
  )
}

// group = several controls inside (tags, language chips, experience rows): use a plain box, not a <label>,
// so clicking the title doesn't press the first button inside.
function Field({ label, required, error, hint, src, wide, group, children }: {
  label: string; required?: boolean; error?: string; hint?: string; src?: Source; wide?: boolean; group?: boolean; children: ReactNode
}) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className="field" style={wide ? { gridColumn: '1 / -1' } : undefined} {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="label">
        {label}{required && <span style={{ color: 'var(--coral-d)' }}> *</span>}{' '}
        {src && <span className="chip teal" style={{ fontSize: 11, padding: '1px 7px' }}>from {src}</span>}
      </span>
      {children}
      {error ? <span className="small" style={{ color: 'var(--coral-d)' }}>{error}</span> : hint ? <span className="small muted">{hint}</span> : null}
    </Tag>
  )
}

function TagInput({ values, onChange, max }: { values: string[]; onChange: (v: string[]) => void; max: number }) {
  const [text, setText] = useState('')
  const full = values.length >= max
  function add(raw: string) {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const next = [...values]
    for (const p of parts) if (next.length < max && !next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, 40))
    onChange(next)
    setText('')
  }
  return (
    <div className="stack-s">
      {values.length > 0 && (
        <div className="row" style={{ gap: 6 }}>
          {values.map((v) => (
            <span key={v} className="chip teal">
              {v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} style={{ border: 0, background: 'none', cursor: 'pointer', padding: '0 0 0 4px', fontSize: 15, lineHeight: 1, color: 'inherit' }}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input
          className="inp grow" value={text} disabled={full}
          placeholder={full ? `That's ${max}. Remove one to add another` : 'e.g. Excel, Python, Public speaking'}
          onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text) } else if (e.key === 'Backspace' && !text && values.length) onChange(values.slice(0, -1)) }}
          onBlur={() => add(text)}
        />
        <button type="button" className="btn sm" onClick={() => add(text)} disabled={full || !text.trim()}>Add</button>
      </div>
      <span className="small muted num">{values.length} / {max}</span>
    </div>
  )
}

const EMPTY_ROW: ExperienceRow = { title: '', org: '', start: '', end: '', description: '' }

function ExperienceList({ rows, onChange }: { rows: ExperienceRow[]; onChange: (r: ExperienceRow[]) => void }) {
  const list = useMemo(() => rows, [rows])
  const upd = (i: number, k: keyof ExperienceRow, v: string) => onChange(list.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  return (
    <div className="stack-m">
      {list.map((r, i) => (
        <div key={i} className="card flat stack-s" style={{ padding: 12 }}>
          <div className="row between"><b className="small">Role {i + 1}</b><button type="button" className="btn xs ghost" onClick={() => onChange(list.filter((_, j) => j !== i))}>Remove</button></div>
          <div className="grid g2" style={{ gap: 10 }}>
            <input className="inp" aria-label={`Role ${i + 1} title`} placeholder="Title, e.g. Marketing Intern" value={r.title} onChange={(e) => upd(i, 'title', e.target.value)} />
            <input className="inp" aria-label={`Role ${i + 1} organisation`} placeholder="Organisation" value={r.org} onChange={(e) => upd(i, 'org', e.target.value)} />
            <input className="inp" aria-label={`Role ${i + 1} start`} placeholder="Start, e.g. Jun 2025" value={r.start} onChange={(e) => upd(i, 'start', e.target.value)} />
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="inp grow" aria-label={`Role ${i + 1} end`} placeholder="End, e.g. Aug 2025" value={r.end === 'Present' ? '' : r.end} disabled={r.end === 'Present'} onChange={(e) => upd(i, 'end', e.target.value)} />
              <label className="check small" style={{ whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={r.end === 'Present'} onChange={(e) => upd(i, 'end', e.target.checked ? 'Present' : '')} />Present
              </label>
            </div>
          </div>
          <input className="inp" aria-label={`Role ${i + 1} description`} placeholder="One line on what you did" maxLength={200} value={r.description} onChange={(e) => upd(i, 'description', e.target.value)} />
        </div>
      ))}
      <button type="button" className="btn sm" onClick={() => onChange([...list, { ...EMPTY_ROW }])} disabled={list.length >= 10} style={{ alignSelf: 'flex-start' }}>
        + Add {list.length ? 'another role' : 'a role'}
      </button>
    </div>
  )
}

// ---------- "More from your LinkedIn" ----------
type Item = Record<string, string | null>
export type LinkedInExtra = Partial<Record<ExtraKey, Item[]>>
type ExtraKey = 'honours_awards' | 'courses' | 'certifications' | 'projects' | 'publications' | 'volunteering'
const EXTRA_MARK = 'From LinkedIn'
// Field names: n8n/README.md, "linkedin-import reply"
const EXTRA_SECTIONS: { key: ExtraKey; title: string; head: (i: Item) => string; sub: (i: Item) => string }[] = [
  { key: 'honours_awards', title: 'Honours and awards', head: (i) => i.title || '', sub: (i) => join(i.issuer, i.associated_with, i.date) },
  { key: 'courses', title: 'Courses', head: (i) => join(i.number, i.title), sub: (i) => i.associated_with || '' },
  { key: 'certifications', title: 'Certifications', head: (i) => i.title || '', sub: (i) => join(i.issuer, i.date) },
  { key: 'projects', title: 'Projects', head: (i) => i.title || '', sub: (i) => join(i.associated_with, span(i.start, i.end)) },
  { key: 'publications', title: 'Publications', head: (i) => i.title || '', sub: (i) => join(i.publisher, i.date) },
  { key: 'volunteering', title: 'Volunteering', head: (i) => join(i.role, i.org), sub: (i) => join(i.cause, span(i.start, i.end)) },
]
function join(...parts: (string | null | undefined)[]) { return parts.map((p) => (p || '').trim()).filter(Boolean).join(' · ') }
function span(a?: string | null, b?: string | null) { return a || b ? `${a || ''} to ${b || 'Present'}`.trim() : '' }
const itemsOf = (extra: LinkedInExtra, key: ExtraKey) => (Array.isArray(extra[key]) ? extra[key]! : []).filter((i) => i && Object.values(i).some(Boolean))

function extraToText(extra: LinkedInExtra, keys: Set<ExtraKey>) {
  const parts = EXTRA_SECTIONS.filter((s) => keys.has(s.key) && itemsOf(extra, s.key).length).map((s) =>
    [s.title.toUpperCase(), ...itemsOf(extra, s.key).map((i) => {
      const line = [s.head(i), s.sub(i)].filter(Boolean).join(' (') + (s.sub(i) && s.head(i) ? ')' : '')
      return '- ' + line + (i.description ? `\n  ${i.description}` : '')
    })].join('\n'))
  return parts.length ? `${EXTRA_MARK}\n\n${parts.join('\n\n')}` : ''
}

function LinkedInExtras({ extra, keep, setKeep }: { extra: LinkedInExtra; keep: Set<ExtraKey>; setKeep: (s: Set<ExtraKey>) => void }) {
  const sections = EXTRA_SECTIONS.filter((s) => itemsOf(extra, s.key).length > 0)
  if (!sections.length) return null
  const toggle = (k: ExtraKey) => { const n = new Set(keep); if (n.has(k)) n.delete(k); else n.add(k); setKeep(n) }
  return (
    <details className="li-extra">
      <summary>
        <b>More from your LinkedIn</b>
        <span className="small muted"> · {sections.map((s) => s.title.toLowerCase()).join(', ')}</span>
      </summary>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>
        Tick a section to add it to your Base CV for the CV studio when you press Continue. Nothing here is saved unless you tick it.
      </p>
      <div className="li-extra-list">
        {sections.map((s) => (
          <fieldset key={s.key} className="li-extra-sec">
            <legend className="sr-only">{s.title}</legend>
            <label className="check">
              <input type="checkbox" checked={keep.has(s.key)} onChange={() => toggle(s.key)} />
              <span><b>{s.title}</b> <span className="small muted">({itemsOf(extra, s.key).length}) · add to my Base CV</span></span>
            </label>
            <ul>
              {itemsOf(extra, s.key).map((i, n) => (
                <li key={n}>
                  <span>{s.head(i) || 'Untitled'}</span>
                  {s.sub(i) && <span className="small muted"> · {s.sub(i)}</span>}
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
      </div>
    </details>
  )
}
