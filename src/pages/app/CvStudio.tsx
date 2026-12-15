// /cv — CV studio: tailor your CV to a role, approving each AI suggestion yourself.
//  1. Your CV: versions from `cv_versions` (own). Add one by uploading a PDF (read in the browser,
//     src/lib/pdfText.ts) or pasting text; edit and save any version.
//  2. Tailor it for: pick an application from the tracker, or type a role (and paste the job ad).
//     "Review my CV" calls n8n `cv-review` (PROPOSED, docs/proposed_contracts.md §3), which writes
//     `cv_suggestions` and replies with them.
//  3. Suggestions: Accept, Edit or Reject each one (the student may update status, final_text, decided_at).
//  4. Save tailored version: swaps each accepted line into the CV (new lines are added at the end) and
//     saves it as a new `cv_versions` row linked to the original and the application. Copy or download it.
// Reads: cv_versions, cv_suggestions, applications (own). Writes: cv_versions, cv_suggestions decisions.
// Webhooks: cv-review.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useUnsavedWork } from '../../lib/unsavedWork'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { callWorkflow, type WorkflowFailure } from '../../lib/callWorkflow'
import { useAuth } from '../../auth/AuthProvider'
import ErrorNotice from '../../components/ErrorNotice'
import BaraPose from '../../components/mascot/BaraPose'
import { pdfToText, MAX_BYTES } from '../../lib/pdfText'
import { useAllowance, allowanceText } from '../../lib/useAllowance'
import TipsSlideshow, { type Tip } from '../../components/TipsSlideshow'
import { confetti } from '../../lib/confetti'
import BaraPeek from '../../components/mascot/BaraPeek'

const CV_TIPS: Tip[] = [
  { art: 'doc', title: 'Save your CV once', text: 'Upload a PDF or paste the text. It stays saved, so you only do this the first time.' },
  { art: 'target', title: 'Pick the role', text: 'Choose a role from your tracker, or type one. The suggestions are tailored to it.' },
  { art: 'tick', title: 'You decide each change', text: 'Accept, edit or reject every suggestion. Nothing changes until you say so.' },
  { art: 'shield', title: 'Only rewording', text: 'The AI rewords what’s already in your CV. It never adds experience you don’t have. Save the result and copy it into your CV template.' },
]

type Version = { id: string; label: string; content_text: string; application_id: string | null; parent_id: string | null; created_at: string }
type AppRow = { id: string; title: string; organisation: string }
type Suggestion = { id: string; position: number; original_text: string | null; suggested_text: string; reason: string; status: 'pending' | 'accepted' | 'rejected' | 'edited'; final_text: string | null }
type Reply = { summary?: string; suggestions: Omit<Suggestion, 'status' | 'final_text'>[] }

const MIN = 50
const MAX = 30000
const LOAD_FAILED = { code: 'load_failed', message: 'We couldn’t load your CVs. Please try again.', retryable: true }
const BAD_INPUT = 'We couldn’t review that CV. Check it has at least a few lines of text and try again.'
const PDF_PROBLEM = {
  not_pdf: 'Please choose a PDF file.',
  too_big: `That file is over ${MAX_BYTES / 1024 / 1024} MB.`,
  no_text: 'We couldn’t read text from that PDF (it may be a scanned image). Paste your CV text instead.',
} as const

// Put the student's decisions into the CV text. Lines that can't be found are added at the end.
function applySuggestions(base: string, list: Suggestion[]): string {
  let text = base
  const added: string[] = []
  for (const s of [...list].sort((a, b) => a.position - b.position)) {
    if (s.status !== 'accepted' && s.status !== 'edited') continue
    const final = (s.final_text ?? s.suggested_text).trim()
    if (s.original_text && text.includes(s.original_text)) text = text.replace(s.original_text, final)
    else added.push(final)
  }
  return added.length ? `${text.trimEnd()}\n\n${added.map((a) => (/^[-•*]/.test(a) ? a : `• ${a}`)).join('\n')}` : text
}

export default function CvStudio() {
  const { session } = useAuth()
  const uid = session?.user.id
  const allowance = useAllowance('cv-review')
  const [versions, setVersions] = useState<Version[]>([])
  const [apps, setApps] = useState<AppRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [selId, setSelId] = useState<string>('')
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [cvError, setCvError] = useState('')
  const [reading, setReading] = useState(false)
  // target
  const [appId, setAppId] = useState('')
  const [role, setRole] = useState('')
  const [org, setOrg] = useState('')
  const [jobText, setJobText] = useState('')
  const [targetError, setTargetError] = useState('')
  // review
  const [reviewing, setReviewing] = useState(false)
  const [failure, setFailure] = useState<WorkflowFailure | null>(null)
  const [summary, setSummary] = useState('')
  const [sugs, setSugs] = useState<Suggestion[]>([])
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [decideError, setDecideError] = useState('')
  const [tailored, setTailored] = useState<Version | null>(null)
  const [copied, setCopied] = useState(false)

  const selected = versions.find((v) => v.id === selId) || null
  const dirty = selected ? text !== selected.content_text : text.trim().length > 0
  useUnsavedWork(dirty, 'Your changes to this CV aren’t saved yet.')

  const load = useCallback(async (keep?: string) => {
    if (!supabase || !uid) return
    setLoading(true)
    setLoadFailed(false)
    const [v, a] = await Promise.all([
      supabase.from('cv_versions').select('id, label, content_text, application_id, parent_id, created_at').order('created_at', { ascending: false }),
      supabase.from('applications').select('id, title, organisation').order('created_at', { ascending: false }),
    ])
    if (v.error || a.error) { console.error('Loading CV studio failed', v.error || a.error); setLoadFailed(true); setLoading(false); return }
    const list = v.data as Version[]
    setVersions(list)
    setApps(a.data as AppRow[])
    const pick = list.find((x) => x.id === keep) || list.find((x) => x.label === 'Base CV') || list[list.length - 1] || null
    setSelId(pick?.id || '')
    setText(pick?.content_text || '')
    setLoading(false)
  }, [uid])

  useEffect(() => { void load() }, [load])

  // When a CV is picked, show the suggestions still waiting on it (from an earlier visit)
  useEffect(() => {
    if (!supabase || !selId) { setSugs([]); return }
    let alive = true
    void supabase.from('cv_suggestions').select('id, position, original_text, suggested_text, reason, status, final_text')
      .eq('cv_version_id', selId).order('created_at', { ascending: false }).order('position', { ascending: true }).limit(20)
      .then(({ data, error }) => {
        if (!alive) return
        if (error) { console.error('Loading suggestions failed', error); return }
        const rows = (data ?? []) as Suggestion[]
        setSugs(rows.some((r) => r.status === 'pending') ? rows : [])
      })
    return () => { alive = false }
  }, [selId])

  function pick(id: string) {
    const v = versions.find((x) => x.id === id)
    setSelId(id)
    setText(v?.content_text || '')
    setSavedMsg(''); setCvError(''); setSummary(''); setFailure(null); setTailored(null)
  }

  async function onPdf(file?: File) {
    if (!file) return
    setCvError('')
    setReading(true)
    const r = await pdfToText(file)
    setReading(false)
    if (!r.ok) { setCvError(PDF_PROBLEM[r.reason]); return }
    setText(r.text)
    setSavedMsg('Read your PDF. Check the text, then save it.')
  }

  async function saveCv(asNew: boolean) {
    if (!supabase) return
    const body = text.trim()
    if (body.length < MIN) { setCvError(`Your CV needs at least ${MIN} characters.`); return }
    if (body.length > MAX) { setCvError(`That’s over ${MAX.toLocaleString()} characters. Please shorten it.`); return }
    setSaving(true); setCvError(''); setSavedMsg('')
    const res = asNew || !selected
      ? await supabase.from('cv_versions').insert({ label: versions.some((v) => v.label === 'Base CV') ? 'My CV' : 'Base CV', content_text: body }).select('id').single()
      : await supabase.from('cv_versions').update({ content_text: body }).eq('id', selected.id).select('id').single()
    setSaving(false)
    if (res.error) { console.error('Saving CV failed', res.error); setCvError('We couldn’t save your CV. Please try again.'); return }
    setSavedMsg('Saved.')
    confetti(document.activeElement)
    await load((res.data as { id: string }).id)
  }

  async function review() {
    setTargetError(''); setFailure(null); setSummary(''); setTailored(null)
    if (!selected) { setTargetError('Save your CV first.'); return }
    if (dirty) { setTargetError('Save your changes to the CV first, so the review uses them.'); return }
    const app = apps.find((a) => a.id === appId)
    const roleTitle = app ? app.title : role.trim()
    if (!roleTitle) { setTargetError('Pick an application from your tracker, or type the role you’re applying for.'); return }
    setReviewing(true)
    const r = await callWorkflow<Reply>('cv-review', {
      cv_version_id: selected.id,
      application_id: app?.id ?? null,
      target: { role_title: roleTitle, organisation: app ? app.organisation : org.trim() || null, job_text: jobText.trim() || null },
    })
    setReviewing(false)
    allowance.refresh()
    if (r.ok) {
      setSummary(r.data.summary || '')
      setSugs((r.data.suggestions || []).map((s) => ({ ...s, status: 'pending' as const, final_text: null })))
      return
    }
    setFailure(r.code === 'bad_input' ? { ...r, message: BAD_INPUT, retryable: false } : r)
  }

  async function decide(s: Suggestion, status: Suggestion['status'], finalText: string | null) {
    if (!supabase) return
    const before = sugs
    setDecideError('')
    setSugs((list) => list.map((x) => (x.id === s.id ? { ...x, status, final_text: finalText } : x)))
    const { error } = await supabase.from('cv_suggestions')
      .update({ status, final_text: finalText, decided_at: status === 'pending' ? null : new Date().toISOString() }).eq('id', s.id)
    if (error) { console.error('Saving decision failed', error); setSugs(before); setDecideError('We couldn’t save that choice. Please try again.') }
  }

  const decided = sugs.filter((s) => s.status !== 'pending').length
  const kept = sugs.filter((s) => s.status === 'accepted' || s.status === 'edited').length
  const preview = useMemo(() => (selected ? applySuggestions(selected.content_text, sugs) : ''), [selected, sugs])
  const targetLabel = (apps.find((a) => a.id === appId)?.title || role.trim() || 'Tailored').slice(0, 60)

  async function saveTailored() {
    if (!supabase || !selected) return
    setSaving(true); setDecideError('')
    const { data, error } = await supabase.from('cv_versions').insert({
      label: `${targetLabel} version`, content_text: preview.slice(0, MAX), parent_id: selected.id, application_id: appId || null,
    }).select('id, label, content_text, application_id, parent_id, created_at').single()
    setSaving(false)
    if (error) { console.error('Saving tailored CV failed', error); setDecideError('We couldn’t save the tailored CV. Please try again.'); return }
    setTailored(data as Version)
    confetti(document.activeElement)
    setVersions((v) => [data as Version, ...v])
  }

  async function copy(t: string) {
    try { await navigator.clipboard.writeText(t); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }
  function download(v: Version) {
    const url = URL.createObjectURL(new Blob([v.content_text], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `${v.label.replace(/[^\w -]+/g, '').trim() || 'CV'}.txt`; a.click()
    URL.revokeObjectURL(url)
  }

  const allow = allowanceText(allowance, 'CV reviews')

  return (
    <div className="wrap" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(26px,3.4vw,36px)' }}>CV studio</h1>
          <p className="muted">Tailor your CV to each role. The AI suggests changes line by line, and nothing changes until you approve it.</p>
        </div>
        <BaraPeek pose="hello" />
      </div>

      {loading ? (
        <div className="row" role="status"><span className="spinner" /><span className="muted">Loading your CVs…</span></div>
      ) : loadFailed ? (
        <ErrorNotice failure={LOAD_FAILED} onRetry={() => void load()} />
      ) : (
        <div className="tool-grid">
          <div className="stack-m">
            {/* 1. Your CV */}
            <section className="card stack-m" aria-labelledby="cv-h">
              <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <h3 id="cv-h" style={{ margin: 0 }}>1. Your CV</h3>
                {versions.length > 0 && (
                  <label className="row small" style={{ gap: 8 }}>
                    <span className="muted">Version</span>
                    <select className="inp" style={{ width: 'auto', padding: '6px 10px', minHeight: 0 }} value={selId} onChange={(e) => pick(e.target.value)}>
                      {versions.map((v) => <option key={v.id} value={v.id}>{v.label} ({new Date(v.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})</option>)}
                    </select>
                  </label>
                )}
              </div>
              {versions.length === 0 && (
                <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
                  <BaraPose pose="hello" size={70} />
                  <p className="small muted" style={{ margin: 0, flex: 1, minWidth: 200 }}>Start with your current CV: upload the PDF or paste the text. We keep it on your account as your Base CV.</p>
                </div>
              )}
              <label className="cv-drop" style={{ padding: 10 }}>
                <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { void onPdf(e.target.files?.[0]); e.target.value = '' }} disabled={reading} />
                <span>{reading ? <><span className="spinner" /> Reading your PDF…</> : <><b>{versions.length ? 'Replace with a PDF' : 'Upload your CV (PDF)'}</b><span className="small muted">, or paste it below</span></>}</span>
              </label>
              <label className="field">
                <span className="label">CV text</span>
                <textarea className="inp cv-text" rows={14} value={text} onChange={(e) => { setText(e.target.value); setSavedMsg('') }} placeholder="Paste your CV here…" />
                <span className="small muted num">{text.length.toLocaleString()} / {MAX.toLocaleString()} characters</span>
              </label>
              {cvError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{cvError}</span>}
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn pri sm" onClick={() => void saveCv(false)} disabled={saving || !dirty}>{saving ? <><span className="spinner" /> Saving…</> : selected ? 'Save changes' : 'Save my CV'}</button>
                {selected && dirty && <button type="button" className="btn sm" onClick={() => void saveCv(true)} disabled={saving}>Save as a new version</button>}
                {savedMsg && <span className="small" role="status" style={{ alignSelf: 'center' }}>{savedMsg}</span>}
              </div>
            </section>

            {/* 2. Target */}
            <section className="card stack-m" aria-labelledby="target-h">
              <h3 id="target-h" style={{ margin: 0 }}>2. Tailor it for</h3>
              {apps.length > 0 && (
                <label className="field">
                  <span className="label">An application on your tracker</span>
                  <select className="inp" value={appId} onChange={(e) => { setAppId(e.target.value); setTargetError('') }}>
                    <option value="">Something else (type it below)</option>
                    {apps.map((a) => <option key={a.id} value={a.id}>{a.title} at {a.organisation}</option>)}
                  </select>
                </label>
              )}
              {!appId && (
                <div className="tracker-form-grid">
                  <label className="field"><span className="label">Role</span>
                    <input className="inp" value={role} onChange={(e) => { setRole(e.target.value); setTargetError('') }} placeholder="e.g. Marketing Management Trainee" />
                  </label>
                  <label className="field"><span className="label">Organisation (optional)</span>
                    <input className="inp" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="e.g. Sample Co" />
                  </label>
                </div>
              )}
              <label className="field">
                <span className="label">Job ad (optional, makes suggestions more specific)</span>
                <textarea className="inp" rows={4} value={jobText} onChange={(e) => setJobText(e.target.value.slice(0, 8000))} placeholder="Paste the job description…" />
              </label>
              {targetError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{targetError}</span>}
              <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="btn pri" onClick={() => void review()} disabled={reviewing || allowance.left === 0}>
                  {reviewing ? <><span className="spinner" /> Reviewing…</> : 'Review my CV'}
                </button>
                {allow && <span className="small muted allow">{allow}</span>}
                {allowance.left === 0 && <Link className="small" to="/pricing">See plans</Link>}
              </div>
              {reviewing && <div className="okbox row small" role="status"><span className="spinner" />Reading your CV against the role, this can take up to a minute…</div>}
              {failure && <ErrorNotice failure={failure} onRetry={() => void review()} retrying={reviewing} onDismiss={() => setFailure(null)} />}
            </section>

            {/* 3. Suggestions */}
            {sugs.length > 0 && (
              <section className="card stack-m" aria-labelledby="sug-h">
                <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <h3 id="sug-h" style={{ margin: 0 }}>3. Suggestions</h3>
                  <span className="small muted">{decided} of {sugs.length} decided, {kept} kept</span>
                </div>
                {summary && <p className="small" style={{ margin: 0 }}>{summary}</p>}
                {decideError && <span className="small" role="alert" style={{ color: 'var(--coral-d)' }}>{decideError}</span>}
                {sugs.map((s) => (
                  <article key={s.id} className={`sug ${s.status}`}>
                    {s.original_text ? (
                      <p className="sug-old small"><span className="sr-only">Your line: </span>{s.original_text}</p>
                    ) : <span className="chip line" style={{ fontSize: 11, alignSelf: 'flex-start' }}>New line</span>}
                    {editing?.id === s.id ? (
                      <textarea className="inp" rows={3} value={editing.text} onChange={(e) => setEditing({ id: s.id, text: e.target.value })} aria-label="Your edited line" autoFocus />
                    ) : (
                      <p className="sug-new"><span className="sr-only">Suggested: </span>{s.status === 'edited' && s.final_text ? s.final_text : s.suggested_text}</p>
                    )}
                    <p className="small muted" style={{ margin: 0 }}>Why: {s.reason}</p>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      {editing?.id === s.id ? (
                        <>
                          <button type="button" className="btn pri sm" onClick={() => { const t = editing.text.trim(); if (t) { void decide(s, 'edited', t); setEditing(null) } }}>Keep my edit</button>
                          <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}>Cancel</button>
                        </>
                      ) : s.status === 'pending' ? (
                        <>
                          <button type="button" className="btn pri sm" onClick={() => void decide(s, 'accepted', s.suggested_text)}>Accept</button>
                          <button type="button" className="btn sm" onClick={() => setEditing({ id: s.id, text: s.suggested_text })}>Edit</button>
                          <button type="button" className="btn ghost sm" onClick={() => void decide(s, 'rejected', null)}>Reject</button>
                        </>
                      ) : (
                        <>
                          <span className={`chip ${s.status === 'rejected' ? 'line' : 'mint'}`} style={{ fontSize: 12 }}>{s.status === 'accepted' ? '✓ Accepted' : s.status === 'edited' ? '✓ Kept your edit' : 'Rejected'}</span>
                          <button type="button" className="btn ghost sm" onClick={() => void decide(s, 'pending', null)}>Undo</button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </section>
            )}

            {/* 4. Tailored version */}
            {sugs.length > 0 && (
              <section className="card stack-m" aria-labelledby="out-h">
                <h3 id="out-h" style={{ margin: 0 }}>4. Your tailored CV</h3>
                {tailored ? (
                  <>
                    <div className="okbox small" role="status">Saved as <b>{tailored.label}</b>. It’s in your versions list.</div>
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" className="btn pri sm" onClick={() => void copy(tailored.content_text)}>{copied ? 'Copied ✓' : 'Copy text'}</button>
                      <button type="button" className="btn sm" onClick={() => download(tailored)}>Download .txt</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="small muted" style={{ margin: 0 }}>{kept ? 'Your accepted lines are swapped in below. New lines go at the end, so move them where they fit after copying.' : 'Accept or edit at least one suggestion to build your tailored CV.'}</p>
                    {kept > 0 && <pre className="cv-preview">{preview}</pre>}
                    <div>
                      <button type="button" className="btn pri sm" onClick={() => void saveTailored()} disabled={!kept || saving}>{saving ? <><span className="spinner" /> Saving…</> : 'Save tailored version'}</button>
                    </div>
                  </>
                )}
              </section>
            )}
          </div>

          <aside className="tool-side stack-m">
            <TipsSlideshow tips={CV_TIPS} label="CV studio tips" />
            {versions.length > 0 && (
              <div className="card flat stack-s">
                <b>Your versions</b>
                <ul className="cv-versions">
                  {versions.map((v) => (
                    <li key={v.id}>
                      <button type="button" className={`linkish${v.id === selId ? ' on' : ''}`} onClick={() => pick(v.id)}>{v.label}</button>
                      <span className="small muted"> ({new Date(v.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
